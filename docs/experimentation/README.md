# Protocole d'expérimentation (bac à sable)

Carte S2-06 · Critère **C1** (protocole), et en appui C2, C4, C5 et C8.

Ce document est la synthèse. Le détail de chaque expérimentation (hypothèses, commandes, mesures, difficultés) est dans un fichier par technologie :

| Fichier | Technologies | Cartes | Date |
|---|---|---|---|
| [terraform-alb.md](terraform-alb.md) | Terraform, EKS, RDS, ECR, CD, AWS Load Balancer Controller, HTTPS sans domaine | S2-01, S2-02, S2-08 | 15/12/2026 |
| [keycloak.md](keycloak.md) | Keycloak (opérateur), OIDC PKCE, JWT | S2-03 | 15/12/2026 |
| [rabbitmq.md](rabbitmq.md) | RabbitMQ (Cluster Operator), messages persistants | S2-04 | 15/12/2026 |
| [monitoring.md](monitoring.md) | Prometheus, Grafana (kube-prometheus-stack) | S2-05 | 15/12/2026 |

## 1. Objectifs

Valider, **avant de développer la fonctionnalité métier**, que chaque brique de l'architecture du POC fonctionne dans l'environnement réel (AWS Academy Learner Lab) et dans ses contraintes : pas de création de rôle IAM, pas de nom de domaine, sessions de 4 heures détruites à chaque fois, budget limité. Chaque essai doit conclure par une **décision argumentée** : adoption, adoption sous condition ou rejet.

Ce protocole ne teste pas un simple appel REST ni des tests unitaires locaux : il porte sur l'hébergement, l'orchestration, l'exposition sécurisée, l'identité, la communication asynchrone et l'observabilité, sur un environnement managé.

## 2. Hypothèses et verdicts

| # | Hypothèse | Verdict | Détail |
|---|---|---|---|
| H1 | Terraform seul recrée l'infrastructure complète (VPC, EKS, RDS, secrets, certificat) avec le rôle imposé LabRole | **Confirmée**, après contournement d'une SCP sur S3 | [terraform-alb.md](terraform-alb.md) |
| H2 | Deux nœuds t3.medium suffisent au POC grâce à la *prefix delegation* (110 pods par nœud) | **Confirmée** pour le nombre de pods ; **mémoire limitante** une fois toute la plateforme installée | [terraform-alb.md](terraform-alb.md), [monitoring.md](monitoring.md) |
| H3 | L'AWS Load Balancer Controller fonctionne avec les seuls droits du nœud (ni IRSA ni Pod Identity) | **Confirmée** | [terraform-alb.md](terraform-alb.md) |
| H4 | Un certificat auto-signé importé dans ACM fournit un HTTPS suffisant pour PKCE, sans nom de domaine | **Confirmée** : contexte sécurisé et flux PKCE S256 complet dans le navigateur | [terraform-alb.md](terraform-alb.md), [keycloak.md](keycloak.md) |
| H5 | Keycloak, installé par son opérateur sur RDS PostgreSQL en TLS, émet des jetons vérifiables par sa JWKS et impose PKCE au client public | **Confirmée** | [keycloak.md](keycloak.md) |
| H6 | RabbitMQ ne perd aucun message persistant, y compris si le consommateur ou le broker redémarre | **Confirmée** sur 1 000 messages par scénario | [rabbitmq.md](rabbitmq.md) |
| H7 | Prometheus collecte les métriques des services (`/metrics`) et Grafana les présente sans ressource dédiée | **Confirmée**, avec des limites mémoire à relever | [monitoring.md](monitoring.md) |
| H8 | Le pipeline pousse dans ECR, avec le SHA de `main` pour étiquette, des images sans vulnérabilité CRITICAL ou HIGH corrigeable | **Confirmée** : 0 vulnérabilité aux scans ECR | [terraform-alb.md](terraform-alb.md) |

## 3. Environnement

| Élément | Valeur |
|---|---|
| Compte | AWS Academy Learner Lab, région us-east-1, rôle LabRole, identifiants temporaires |
| Kubernetes | EKS 1.37, 2 nœuds t3.medium (Amazon Linux 2023), sous-réseaux publics, sans NAT Gateway |
| Base | RDS PostgreSQL 17 db.t3.micro, sous-réseaux privés, TLS imposé, sans Multi-AZ |
| Outils | Terraform 1.15.8 (provider AWS 6.75.0), Helm 4.1.0, kubectl, AWS CLI v2, GitHub Actions |
| Briques | AWS Load Balancer Controller 3.8.0 ; Keycloak 26.8.2 (opérateur) ; RabbitMQ 4.3.4 (Cluster Operator 2.23.3, cert-manager 1.21.3) ; kube-prometheus-stack 96.2.2 |
| Poste | WSL Ubuntu ; vérifications navigateur dans Chrome |

## 4. Technologies et interactions

```mermaid
flowchart LR
  subgraph CI["GitHub Actions"]
    CD["cd.yml<br/>build, Trivy, push"]
  end
  ECR[("ECR<br/>tag = SHA")]
  TF["Terraform<br/>bootstrap + dev"]

  subgraph AWS["Learner Lab, us-east-1"]
    ALB["ALB HTTPS<br/>certificat auto-signé ACM"]
    subgraph EKS["EKS 1.37"]
      LBC["AWS Load Balancer<br/>Controller"]
      FE["web-app"]
      KC["Keycloak<br/>(opérateur)"]
      CAT["catalog-service"]
      MQ["RabbitMQ<br/>(Cluster Operator)"]
      PROM["Prometheus<br/>+ Grafana"]
    end
    RDS[("RDS PostgreSQL 17")]
    SM["Secrets Manager"]
  end

  User["Navigateur"] -->|"HTTPS, PKCE S256"| ALB
  ALB -->|"/"| FE
  ALB -->|"/auth"| KC
  LBC -.->|"crée et configure"| ALB
  KC -->|"JDBC TLS"| RDS
  CAT -->|"client credentials"| KC
  CAT -->|"article.publie"| MQ
  PROM -.->|"scrape /metrics"| CAT
  PROM -.->|"scrape"| MQ
  SM -.->|"identifiants RDS"| KC
  CD --> ECR
  ECR -->|"pull"| FE
  ECR -->|"pull"| CAT
  TF -->|"provisionne"| AWS
```

## 5. Méthode et reproductibilité

- **Une session de lab = un cycle complet** : `scripts/session-start.sh`, `terraform apply`, installation des briques, mesures, `scripts/session-end.sh`, `terraform destroy`. Toutes les commandes figurent dans chaque fichier et dans les README de `infra/terraform/` et `infra/platform/*/`.
- **Tout est versionné** : Terraform, valeurs Helm, manifestes, realm Keycloak (sans secret), dashboard Grafana, scripts de test (`keycloak-token.mjs`). Les secrets sont générés pendant la session et ne quittent pas le cluster ou Secrets Manager.
- **Mesures** : durées chronométrées (`time`), compteurs et latences de PerfTest pour RabbitMQ, histogrammes Prometheus pour la latence HTTP, vérifications dans le navigateur (contexte sécurisé, flux PKCE).

## 6. Résultats clés

| Mesure | Résultat |
|---|---|
| Création de l'environnement (`terraform apply` de dev, 30 ressources) | **14 min 58 s**, dont 10 min 25 s pour le cluster EKS |
| Capacité des nœuds | 110 pods par nœud (au lieu d'environ 17) |
| ALB : création puis première réponse | 13 s pour l'adresse, environ 2 min pour être actif ; HTTP → 301, HTTPS → 200 |
| Contexte sécurisé avec certificat auto-signé | `isSecureContext = true`, SHA-256 Web Crypto disponible, flux PKCE S256 complet |
| Keycloak | opérateur Ready en 68 s, realm importé en 1 min 17 s, jeton RS256 vérifié par la JWKS |
| RabbitMQ, 1 000 messages persistants | 1 000 reçus, 0 perdu ; latence médiane 6,5 ms, p99 29,4 ms |
| RabbitMQ, consommateur arrêté puis relancé | 1 000 messages en file puis 1 000 reçus |
| RabbitMQ, broker supprimé | 1 000 messages conservés, pod de nouveau Ready en 69 s |
| Observabilité | 19 cibles Prometheus actives ; p95 de catalog-service ≈ 4,8 ms ; 0 erreur 5xx |
| Images | 0 vulnérabilité aux scans ECR des 3 images |

## 7. Difficultés principales

| Difficulté | Solution | Enseignement |
|---|---|---|
| Une SCP du lab interdit `s3:GetBucketObjectLockConfiguration` : `aws_s3_bucket` échoue | Buckets créés par l'AWS CLI (`terraform_data`), configurations gérées par Terraform | Le lab impose des restrictions invisibles dans la documentation : tester tôt |
| Le front captait `/auth` dans le groupe d'ALB | Annotation `group.order` (Keycloak avant le front) | L'ordre des règles d'un ALB partagé doit être explicite |
| Utilisateurs importés sans le rôle par défaut : console du compte en 401 | `default-roles-collector` ajouté dans le realm | Un import JSON ne donne pas les rôles par défaut |
| Opérateur Keycloak en échec faute de CRD ; opérateur RabbitMQ dépendant de cert-manager | Installation complète des CRD ; cert-manager ajouté | Lire les prérequis de chaque opérateur |
| Grafana et ses sidecars tués par manque de mémoire ; job d'import non planifiable | Limites relevées d'après `kubectl top` | Dimensionner sur mesure, pas avec les valeurs par défaut |
| Image avec `USER node` non numérique refusée par `runAsNonRoot` | `runAsUser: 1000` dans le déploiement | À appliquer à tous les services |

## 8. Décisions par technologie

| Besoin | Retenu | Écarté ou reporté | Justification |
|---|---|---|---|
| Infrastructure as Code | **Terraform**, ressources EKS natives avec LabRole | Module `terraform-aws-modules/eks`, eksctl | Ils créent des rôles IAM, interdits dans le lab. Recréation complète en 15 min |
| Entrée HTTP(S) | **AWS Load Balancer Controller + ALB** | Ingress NGINX | Ingress NGINX est en fin de vie depuis mars 2026 ; l'ALB est managé et termine le TLS avec ACM |
| Certificat | **Auto-signé importé dans ACM** (POC) | Certificat ACM validé par DNS | Pas de nom de domaine dans le POC ; le contexte sécurisé suffit à PKCE. Domaine et certificat de confiance = cible |
| Identité | **Keycloak, opérateur officiel** | Amazon Cognito ; chart codecentric/keycloakx ; Bitnami | Rôles acheteur/vendeur/admin natifs, portabilité, ressources déclaratives versionnables ; Cognito reste une option managée en cible |
| Messagerie | **RabbitMQ, Cluster Operator** | Amazon MQ, SNS + SQS | Routage par motifs (`article.*`), persistance démontrée, protocole AMQP portable. Amazon MQ = cible managée naturelle (même protocole) |
| Observabilité | **kube-prometheus-stack** | CloudWatch Container Insights | Standard Kubernetes, ServiceMonitor déclaratif, dashboards versionnés ; pas de coût par métrique |
| Installation des briques | **Opérateurs et charts officiels** | Charts et images Bitnami | Catalogue gratuit de Bitnami fortement réduit depuis 2025 ; versions officielles mieux maintenues |
| Livraison | **CD vers ECR**, étiquette = SHA, Trivy bloquant, étiquettes immuables | Pousser l'image construite en PR | Une image de PR ne correspond pas au commit fusionné (squash) |

## 9. Limites

- **Sécurité imposée par le lab** : LabRole partagé par tous les pods (pas de moindre privilège), API EKS publique, nœuds en sous-réseaux publics sans NAT, pas de chiffrement KMS géré par le client, secrets GitHub temporaires au lieu d'OIDC. Ces écarts alimentent le plan de remédiation (C8).
- **Disponibilité** : 1 instance de Keycloak et de RabbitMQ, RDS sans Multi-AZ, Prometheus sans volume persistant.
- **Capacité** : la mémoire des 2 nœuds t3.medium est le facteur limitant (requests entre 63 % et 80 %). Pour le test de charge, prévoir de la marge ou des nœuds t3.large (autorisés par le lab).
- **Alternatives managées** (Cognito, Amazon MQ, SNS/SQS, Container Insights) comparées sur critères, **non testées**.
- Le producteur et le consommateur NestJS de RabbitMQ seront validés avec la fonctionnalité métier (S3-04).

## 10. Version courte (pour la vidéo)

> **Objectif** : vérifier, dans l'AWS Academy Learner Lab, que chaque brique du POC fonctionne malgré trois contraintes fortes : pas de rôle IAM, pas de nom de domaine, environnement détruit toutes les 4 heures.
>
> **Méthode** : une session = un cycle complet et reproductible : Terraform crée l'environnement, chaque brique est installée par son opérateur officiel, des mesures sont prises, puis tout est détruit. Tout est versionné dans le dépôt.
>
> **Résultats** :
> - environnement complet recréé en **15 minutes** (EKS, RDS, ALB) ;
> - **HTTPS sans domaine** grâce à un certificat auto-signé dans ACM : la connexion **PKCE** fonctionne ;
> - **Keycloak** émet des jetons vérifiés par sa JWKS, PKCE imposé au front ;
> - **RabbitMQ** : 1 000 messages sur 1 000, aucune perte même après l'arrêt du consommateur ou du broker, latence médiane **6,5 ms** ;
> - **Prometheus et Grafana** : toutes les cibles collectées, p95 de **4,8 ms** ;
> - images livrées par le CD **sans vulnérabilité**.
>
> **Difficultés** : une restriction cachée du lab sur S3, l'ordre des règles de l'ALB, les rôles par défaut de Keycloak, la mémoire des nœuds. Chacune a été corrigée et documentée.
>
> **Décision** : architecture adoptée (Terraform, ALB, Keycloak, RabbitMQ, Prometheus/Grafana). Les écarts imposés par le lab (LabRole partagé, pas de domaine, pas de NAT) deviennent le plan de remédiation vers la cible.
