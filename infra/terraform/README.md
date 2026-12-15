# Terraform (AWS Academy Learner Lab, us-east-1)

Contraintes du Learner Lab : voir [ADR-0004](../../docs/adr/0004-learner-lab.md). Région **us-east-1**, rôle **LabRole** pour le cluster et les nœuds, aucune ressource `aws_iam_*` créée, ni module `terraform-aws-modules/eks` ni eksctl (ils créent des rôles).

## Deux racines

| Racine | Contenu | Cycle de vie | State |
|---|---|---|---|
| [`bootstrap/`](bootstrap/) | Bucket du state (versionné, chiffré), 3 dépôts ECR (scan à la poussée, étiquettes immuables, cycle de vie), bucket privé des photos ([ADR-0005](../../docs/adr/0005-stockage-photos-s3.md)) | Créée **une fois**, conservée entre les sessions | Local au premier `apply`, puis migré dans le bucket |
| [`environments/dev/`](environments/dev/) | VPC sur 2 zones sans NAT Gateway, EKS + node group (2 × `t3.medium`, IMDSv2 avec hop limit 2), add-ons `vpc-cni` (NetworkPolicy activées, *prefix delegation* : 110 pods par nœud), `coredns`, `kube-proxy`, `aws-ebs-csi-driver`, `metrics-server`, RDS PostgreSQL `db.t3.micro`, secret Secrets Manager, certificat auto-signé importé dans ACM | Créée en **début** de session, **détruite** en fin de session | Bucket S3, clé `dev/terraform.tfstate`, verrouillage natif (`use_lockfile`) |

```mermaid
flowchart LR
  subgraph bootstrap["bootstrap (conservé)"]
    state[(S3 state)]
    ecr[ECR x3]
    photos[(S3 photos)]
  end
  subgraph dev["environments/dev (détruit à chaque session)"]
    subgraph public["Sous-réseaux publics (2 AZ)"]
      nodes[Nœuds EKS<br/>LabRole]
      alb[ALB<br/>créé par l'Ingress, S2-02]
    end
    subgraph private["Sous-réseaux privés (2 AZ)"]
      rds[(RDS PostgreSQL)]
    end
    cp[Plan de contrôle EKS]
    sm[Secrets Manager]
    acm[ACM<br/>certificat auto-signé]
  end
  dev -. state .-> state
  nodes -->|5432, groupe de sécurité du cluster| rds
  nodes -->|pull| ecr
  alb --> nodes
  alb -. certificat .-> acm
  cp --- nodes
```

## Prérequis (WSL)

Terraform ≥ 1.10 (verrouillage natif du state S3), AWS CLI v2, kubectl, et les identifiants de la session du lab dans `~/.aws/credentials`.

## Socle : une seule fois

```bash
cd infra/terraform/bootstrap
terraform init
terraform apply                 # décision de l'utilisateur
# Migration du state local dans le bucket qui vient d'être créé
cp backend.tf.example backend.tf
terraform init -migrate-state -backend-config="bucket=$(terraform output -raw state_bucket)"
```

`backend.tf` n'est pas versionné (le premier `apply` doit pouvoir se faire sans bucket). Sur un autre PC : refaire la copie, puis `terraform init -backend-config="bucket=collector-tfstate-<compte>"`.

Les deux buckets sont créés par l'AWS CLI (ressource `terraform_data`) et non par `aws_s3_bucket` : le provider lit la configuration Object Lock de chaque bucket, ce que la SCP du Learner Lab refuse (`s3:GetBucketObjectLockConfiguration`, erreur constatée le 15/12/2026). Leurs configurations (versioning, chiffrement, blocage public, politique, CORS, cycle de vie) restent gérées par Terraform. Les buckets sont protégés (`prevent_destroy`). Les dépôts ECR sont supprimables même s'ils contiennent des images (`force_delete`, POC uniquement).

## À chaque session

```bash
./scripts/session-start.sh            # identité, LabRole, terraform init du state distant
terraform -chdir=infra/terraform/environments/dev plan -out tfplan
time terraform -chdir=infra/terraform/environments/dev apply tfplan   # décision de l'utilisateur ; noter la durée
./scripts/session-start.sh            # kubeconfig, nœuds, StorageClass gp3 par défaut
```

`./scripts/session-start.sh --github-secrets` met aussi à jour les trois secrets AWS de l'environment GitHub `production` à partir de `~/.aws/credentials`.

## Fin de session

```bash
./scripts/session-end.sh              # supprime Ingress, Services LoadBalancer et PVC, attend la libération des ALB et des volumes EBS
terraform -chdir=infra/terraform/environments/dev destroy             # décision de l'utilisateur
```

Puis vérifier dans la console : ni cluster, ni base, ni ALB, ni volume EBS orphelin.

## Choix et écarts (POC → cible)

| Sujet | POC (Learner Lab) | Cible (compte AWS complet) |
|---|---|---|
| Rôles IAM | LabRole pour le cluster, les nœuds et, par héritage, les pods | Un rôle par composant (Pod Identity ou IRSA), moindre privilège |
| Réseau | Nœuds en sous-réseaux publics, pas de NAT Gateway | Nœuds en sous-réseaux privés, une NAT Gateway par zone |
| API Kubernetes | Point d'accès public ouvert à toute adresse (authentification IAM) | Accès privé, ou point d'accès public limité à des plages d'adresses |
| Base | Mono-AZ, sans sauvegarde ni protection contre la suppression | Multi-AZ, sauvegardes, `deletion_protection` |
| Certificat | Auto-signé, clé privée dans le state (bucket chiffré) | Domaine + certificat ACM validé par DNS |
| Secrets Kubernetes | Chiffrement par défaut d'EKS | Chiffrement d'enveloppe avec une clé KMS gérée par le client |
| CORS des photos | `https://*.us-east-1.elb.amazonaws.com` (le nom de l'ALB change à chaque session) | Origine exacte du domaine |

Ces écarts alimentent le plan de remédiation (critère C8).

## Vérifications

La CI (job `terraform`) lance `terraform fmt -check`, `terraform validate` sur les deux racines et `tflint`. En local :

```bash
terraform fmt -recursive infra/terraform
terraform -chdir=infra/terraform/environments/dev init -backend=false && terraform -chdir=infra/terraform/environments/dev validate
(cd infra/terraform && tflint --recursive --config "$(pwd)/.tflint.hcl")
```

Les fichiers `*.tfvars`, `*.tfstate` et `tfplan` ne sont jamais versionnés ; `.terraform.lock.hcl` l'est (générer avec `terraform providers lock -platform=linux_amd64 -platform=windows_amd64` dans chaque racine).
