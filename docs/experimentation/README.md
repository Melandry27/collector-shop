# Protocole d'expérimentation (bac à sable)

Une section par technologie testée. Cette version couvre deux expérimentations menées le 15/12/2026 dans le Learner Lab : **Terraform + EKS/RDS** (cartes S2-01) et **ALB + HTTPS** (S2-02), plus le premier **CD** (S2-08). Critères visés : C1 (protocole), C2, C4 et C5 (environnement managé).

## 1. Objectifs et hypothèses

| # | Hypothèse | Verdict |
|---|---|---|
| H1 | Terraform seul crée l'infrastructure complète (réseau, EKS, RDS, secret, certificat) dans les contraintes du Learner Lab (LabRole, pas de création IAM) | Confirmée |
| H2 | Un nœud t3.medium peut accueillir bien plus que 17 pods grâce à la prefix delegation (110 attendus) | Confirmée |
| H3 | L'AWS Load Balancer Controller fonctionne sans IRSA ni Pod Identity, avec les droits du nœud (LabRole) | Confirmée |
| H4 | Un certificat auto-signé importé dans ACM permet un ALB en HTTPS sans nom de domaine | Confirmée (avertissement de certificat attendu côté navigateur) |
| H5 | La CI pousse des images signées par le SHA du commit dans ECR après un scan Trivy bloquant | Confirmée |

## 2. Environnement de test

| Élément | Valeur |
|---|---|
| Compte, région | AWS Academy Learner Lab, us-east-1 |
| Kubernetes (EKS) | 1.37 (nœuds v1.37.3-eks, Amazon Linux 2023, containerd 2.3.7) |
| Nœuds | 2 × t3.medium, sous-réseaux publics ; RDS PostgreSQL db.t3.micro en sous-réseaux privés, sans Multi-AZ |
| Terraform | 1.15.8 ; provider hashicorp/aws 6.75.0, tls 4.4.2, random 3.9.1 |
| Helm | 4.1.0 ; chart `eks/aws-load-balancer-controller` 3.8.0 (contrôleur v3.8.0) |
| Poste | WSL Ubuntu, AWS CLI, kubectl, gh |

## 3. Technologies et interactions

```mermaid
flowchart LR
  GH[GitHub Actions<br/>cd.yml] -->|build + Trivy + push<br/>tag = SHA| ECR[(ECR<br/>3 dépôts)]
  TF[Terraform<br/>bootstrap + dev] --> VPC[VPC, EKS, RDS,<br/>Secrets Manager, ACM]
  Client[Navigateur / curl] -->|80 → 301| ALB[ALB internet-facing<br/>groupe collector]
  Client -->|443, certificat auto-signé ACM| ALB
  ALB -->|target-type ip, /healthz| Pods[Pods web-app<br/>nginx :8080]
  LBC[AWS Load Balancer Controller<br/>kube-system] -->|crée ALB, listeners,<br/>target groups| ALB
  Ing[Ingress alb] --> LBC
  ECR -->|pull par le nœud| Pods
```

Le contrôleur observe l'Ingress, crée l'ALB et ses listeners par l'API ELBv2 avec les droits du nœud (LabRole) et enregistre directement les IP des pods comme cibles.

## 4. Étapes de reproduction

Prérequis : identifiants du lab dans `~/.aws/credentials` (vérifier avec `aws sts get-caller-identity --query Account`).

```bash
# 1. Socle (une seule fois). Voir infra/terraform/README.md
cd infra/terraform/bootstrap
terraform init && terraform plan -out tfplan && terraform apply tfplan
cp backend.tf.example backend.tf
terraform init -migrate-state -backend-config="bucket=collector-tfstate-<compte>"

# 2. À chaque session
./scripts/session-start.sh --github-secrets          # vérifications, state distant, secrets GitHub
terraform -chdir=infra/terraform/environments/dev plan -out tfplan
time terraform -chdir=infra/terraform/environments/dev apply tfplan
rm infra/terraform/environments/dev/tfplan
./scripts/session-start.sh                           # kubeconfig, nœuds, StorageClass gp3

# 3. Premier CD
gh workflow run cd.yml --ref main && gh run watch
aws ecr describe-images --repository-name web-app --query 'imageDetails[].imageTags'

# 4. AWS Load Balancer Controller (commande complète en tête de
#    infra/platform/aws-load-balancer-controller/values.yaml)
helm repo add eks https://aws.github.io/eks-charts && helm repo update
helm upgrade --install aws-load-balancer-controller eks/aws-load-balancer-controller \
  --version 3.8.0 -n kube-system -f infra/platform/aws-load-balancer-controller/values.yaml \
  --set clusterName=collector-dev --set region=us-east-1 \
  --set vpcId="$(terraform -chdir=infra/terraform/environments/dev output -raw vpc_id)" --wait

# 5. Démonstration (voir infra/platform/aws-load-balancer-controller/demo/README.md)
export WEB_APP_IMAGE=<registre ECR>/web-app:<SHA de main>
export CERTIFICATE_ARN="$(terraform -chdir=infra/terraform/environments/dev output -raw certificate_arn)"
kubectl apply -f namespace.yaml
envsubst < web-app.yaml | kubectl apply -f -
envsubst < ingress.yaml | kubectl apply -f -
curl -sI http://<dns-alb>      # 301
curl -skI https://<dns-alb>    # 200
```

## 5. Résultats

| Mesure | Résultat |
|---|---|
| `terraform apply` du socle (après correction) | 14 ressources, **1 min 14 s** (23 ressources dans le state après migration, `plan` = no changes) |
| `terraform plan` de `dev` | 30 ressources à créer, 0 modification, 0 destruction, 23 s |
| `terraform apply` de `dev` | 30 ressources, **14 min 58 s** (cluster EKS 10 min 25 s, node group 1 min 59 s, add-ons 16 à 46 s, RDS en parallèle) |
| `session-start.sh` après l'apply | 1 min 22 s ; 2 nœuds Ready ; StorageClass `gp3` par défaut |
| Capacité des nœuds | `pods: 110` sur chacun (H2) ; `aws-node` 2/2 avec `aws-eks-nodeagent` ; `metrics-server` ×2 Running ; `kubectl top nodes` répond (CPU 2 %, mémoire 16-17 %) |
| CD `cd.yml` (run 49551887501) | succès en environ 50 s ; 3 jobs de 29 à 49 s (build, Trivy bloquant, push) |
| ECR | tag SHA du commit de `main` présent dans les 3 dépôts ; scan à l'envoi (BASIC) : `web-app` COMPLETE sans vulnérabilité ; les deux autres encore IN_PROGRESS à la lecture |
| Installation du contrôleur | 42 s, Deployment 2/2 Ready, aucun message d'erreur dans les logs, compte de service sans annotation de rôle (H3) |
| Création de l'ALB | adresse DNS obtenue 13 s après l'application de l'Ingress ; état `provisioning` puis réponse 301 après **127 s** |
| `curl -sI http://<dns>` | `301`, `Location: https://<dns>:443/` |
| `curl -skI https://<dns>` | `HTTP/2 200` ; `/healthz` = 200 ; 2 cibles `healthy` |
| Contexte sécurisé (vérifié dans Chrome, certificat auto-signé accepté) | `window.isSecureContext = true` ; `crypto.subtle.digest` SHA-256 fonctionne : **PKCE utilisable sans nom de domaine** |
| Certificat servi | auto-signé `O=Collector.shop (POC)`, `CN=*.us-east-1.elb.amazonaws.com`, valable jusqu'au 14/01/2027 (H4) |

## 6. Difficultés rencontrées

| Difficulté | Cause | Solution |
|---|---|---|
| Premier `apply` du socle en échec (403) | Une SCP du Learner Lab refuse `s3:GetBucketObjectLockConfiguration`, que le provider AWS appelle après la création d'un `aws_s3_bucket` | Les buckets sont créés par l'AWS CLI (`terraform_data`, idempotent : `head-bucket \|\| create-bucket`) ; leurs configurations restent des ressources `aws_s3_bucket_*`. Les buckets déjà créés ont été retirés du state (`terraform state rm`, rien supprimé dans AWS) puis repris sans recréation. Correctif dans la PR #44 |
| `terraform output` impossible pendant la migration du state | `backend.tf` copié mais non initialisé : le nom du bucket sortait vide | Passer le nom du bucket en clair (`collector-tfstate-<compte>`) à `init -migrate-state` |
| Scan ECR en « FAILED » sur 1 manifeste par image | buildx publie un index OCI avec un manifeste d'attestation (non exécutable), que le scan ne sait pas lire (`UnsupportedImageError`) | Comportement attendu ; le scan significatif est celui du manifeste de l'image. Le Trivy bloquant de la CI reste le contrôle de référence |
| `/auth` (Keycloak, S2-03) servait la page du front | Dans un groupe d'ALB, la règle `/*` du front passait avant `/auth` (ordre alphabétique des Ingress) | Annotation `group.order` : Keycloak 10, front 100 |
| ALB injoignable les 2 premières minutes | Provisionnement de l'ALB (état `provisioning`) | Attendre l'état actif avant de tester ; compter environ 2 minutes |

## 7. Limites identifiées

- **Certificat auto-signé** : avertissement dans le navigateur, à accepter manuellement. Cible : nom de domaine et certificat ACM de confiance.
- **Droits du nœud** : le contrôleur et tous les pods héritent des droits du LabRole, sans moindre privilège. Cible : un rôle IAM par composant (Pod Identity ou IRSA).
- **Nœuds en sous-réseaux publics, sans NAT Gateway, RDS sans Multi-AZ** : choix de coût du lab.
- **ALB hors Terraform** : créé par un Ingress, il doit être supprimé par `session-end.sh` avant `terraform destroy`, sinon le VPC ne peut pas être détruit.
- **Mise à jour des secrets GitHub** à chaque session (OIDC GitHub → AWS impossible dans le lab).
- Le correctif des buckets (PR #44) n'est pas encore fusionné dans `main` au moment de l'essai.

## 8. Décision

- **Terraform** (`aws_eks_cluster`, `aws_eks_node_group` avec LabRole) : **adopté**. L'infrastructure complète se recrée en environ 15 minutes à chaque session.
- **AWS Load Balancer Controller + ACM** : **adopté** pour l'entrée HTTPS du POC ; il fonctionne avec les droits du nœud et un certificat auto-signé. Ingress NGINX reste écarté (fin de vie).
- **CD vers ECR (tag = SHA, Trivy bloquant)** : **adopté**.
- Contexte sécurisé validé sur l'ALB (`isSecureContext` et SHA-256 WebCrypto) : PKCE est utilisable sans domaine. Reste à valider le parcours de connexion complet (S2-03).
