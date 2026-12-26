# Déploiement applicatif (Helm)

Carte S3-07 · Critères C2, C4, C5 et C8.

Un chart commun, `charts/collector-service`, installé **trois fois** (une release par composant) avec un fichier de valeurs par composant :

| Release | Valeurs | Chemin sur l'ALB | Ordre | Sorties réseau autorisées |
|---|---|---|---|---|
| `catalog-service` | `values/catalog-service.yaml` | `/api/catalog` | 20 | PostgreSQL, RabbitMQ, Keycloak (JWKS), S3 et métadonnées AWS |
| `notification-service` | `values/notification-service.yaml` | `/api/notifications` | 30 | PostgreSQL, RabbitMQ, Keycloak (JWKS) |
| `web-app` | `values/web-app.yaml` | `/` | 100 | Aucune (DNS seulement) |

Pourquoi un seul chart : les trois composants ont le même modèle d'exécution (HTTP sans état derrière l'ALB). Trois copies des mêmes modèles auraient divergé ; ici, une correction de sécurité s'applique partout. Les releases restent indépendantes : chacune a son historique et son retour arrière.

## Ce que le chart installe

Deployment (2 réplicas, mise à jour sans pod en moins), Service, Ingress `alb` du groupe `collector`, ServiceAccount sans jeton, NetworkPolicy et ServiceMonitor.

- **Sécurité** : utilisateur non root, racine en lecture seule, aucune capacité Linux, profil seccomp, namespace en Pod Security `restricted`. La NetworkPolicy refuse tout flux non listé : seul `catalog-service` peut joindre les métadonnées de l'instance, donc obtenir les droits de LabRole (mesure compensatoire de l'[ADR-0004](../../docs/adr/0004-learner-lab.md)).
- **Secrets** : `rds` est synchronisé depuis Secrets Manager par External Secrets Operator ; `rabbitmq` est copié du Secret généré par l'opérateur RabbitMQ. Aucun secret dans les valeurs.
- **Mise à jour sans coupure** : un nouveau pod n'est prêt qu'une fois sain dans l'ALB (*readiness gate*), un ancien attend 15 s avant l'arrêt.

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
