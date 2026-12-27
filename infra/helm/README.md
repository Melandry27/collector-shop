# Déploiement applicatif (Helm)

Cartes S3-07 et S3-08 · Critères C2, C4, C5 et C8.

Un chart commun, `charts/collector-service`, installé **trois fois** (une release par composant) avec un fichier de valeurs par composant :

| Release | Valeurs | Chemin sur l'ALB | Ordre | Sorties réseau autorisées |
|---|---|---|---|---|
| `catalog-service` | `values/catalog-service.yaml` | `/api/catalog` | 20 | PostgreSQL, RabbitMQ, Keycloak (JWKS), S3 et métadonnées AWS |
| `notification-service` | `values/notification-service.yaml` | `/api/notifications` | 30 | PostgreSQL, RabbitMQ, Keycloak (JWKS) |
| `web-app` | `values/web-app.yaml` | `/` | 100 | Aucune (DNS seulement) |

Pourquoi un seul chart : les trois composants ont le même modèle d'exécution (HTTP sans état derrière l'ALB). Trois copies des mêmes modèles auraient divergé ; ici, une correction de sécurité s'applique partout. Les releases restent indépendantes : chacune a son historique et son retour arrière.

## Ce que le chart installe

Deployment (2 réplicas, mise à jour sans pod en moins), Service, Ingress `alb` du groupe `collector`, ServiceAccount sans jeton, NetworkPolicy, ServiceMonitor, HorizontalPodAutoscaler et PodDisruptionBudget.

- **Sécurité** : utilisateur non root, racine en lecture seule, aucune capacité Linux, profil seccomp, namespace en Pod Security `restricted`. La NetworkPolicy refuse tout flux non listé : seul `catalog-service` peut joindre les métadonnées de l'instance, donc obtenir les droits de LabRole (mesure compensatoire de l'[ADR-0004](../../docs/adr/0004-learner-lab.md)).
- **Secrets** : `rds` est synchronisé depuis Secrets Manager par External Secrets Operator ; `rabbitmq` est copié du Secret généré par l'opérateur RabbitMQ. Aucun secret dans les valeurs.
- **Mise à jour sans coupure** : un nouveau pod n'est prêt qu'une fois sain dans l'ALB (*readiness gate*), un ancien attend 15 s avant l'arrêt.

## Disponibilité et montée en charge (S3-08)

| Mécanisme | Réglage | Effet attendu |
|---|---|---|
| Réplicas | 2 au minimum par composant | La perte d'un pod ne coupe pas le service |
| `topologySpreadConstraints` | Par zone, puis par nœud (souple) | Les 2 pods sont dans 2 zones différentes |
| Sondes | `startup`, `readiness` (PostgreSQL), `liveness` (processus) | Un pod sans base sort du trafic sans être redémarré |
| HorizontalPodAutoscaler | CPU 70 % de la demande ; catalog-service 2 à 6, notification-service 2 à 3, web-app 2 à 4 | Ajout de pods en quelques dizaines de secondes, retrait après 2 minutes de calme |
| PodDisruptionBudget | 1 pod gardé | Une vidange de nœud ne retire pas tous les pods |

Les plafonds viennent de la base : RDS `db.t3.micro` accepte environ 80 connexions. Avec 5 connexions par pod (`DB_POOL_MAX`), le pire cas est (6 + 3) x 5 = 45, plus 10 pendant une mise à jour (un pod de plus par service) et 10 pour Keycloak (`poolMaxSize`), soit **65**. Au-delà, c'est la base qu'il faut agrandir, pas le nombre de pods.

Suivi : `kubectl -n collector get hpa -w` et le dashboard Grafana « Collector.shop : disponibilité et montée en charge ». Pas de Cluster Autoscaler dans le POC : le nombre de nœuds est fixe (limite du lab), c'est la cible.

## Déployer pendant une session

```bash
./scripts/session-start.sh --github-secrets
terraform -chdir=infra/terraform/environments/dev plan -var node_instance_type=t3.large -out tfplan
terraform -chdir=infra/terraform/environments/dev apply tfplan       # ≈ 15 min
./scripts/session-start.sh                                           # kubeconfig, StorageClass
./scripts/deploy-platform.sh                                         # ALB, secrets, Keycloak, RabbitMQ, monitoring
gh workflow run cd.yml --ref main && gh run watch                    # images, Helm, smoke test
```

`t3.large` est conseillé : sur 2 × `t3.medium`, la plateforme réserve déjà 63 à 80 % de la mémoire des nœuds (mesures du 15/12).

À la main, sans passer par la CI : `./scripts/deploy-apps.sh <SHA de main>`, puis `./scripts/smoke-test.sh https://<ALB> <SHA de main>`.

## Diagnostic

```bash
kubectl -n collector get pods,ingress,externalsecret
kubectl -n collector logs deployment/catalog-service
helm -n collector history catalog-service
helm -n collector rollback catalog-service          # version précédente
```

Si un service ne joint plus une dépendance, vérifier d'abord la NetworkPolicy, en la désactivant le temps du test : `kubectl -n collector delete networkpolicy <composant>` (le prochain déploiement la recrée).

## Écarts POC → cible

Chart lu depuis le dépôt (cible : chart signé dans un registre OCI) ; un seul environnement ; un même utilisateur PostgreSQL et RabbitMQ pour les deux services (cible : un compte par service, droits limités) ; la règle d'entrée de la NetworkPolicy autorise tout le VPC, faute de pouvoir distinguer l'ALB des pods.
