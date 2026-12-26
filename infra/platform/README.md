# Briques de plateforme (Helm)

| Dossier | Chart | Rôle | Carte |
|---|---|---|---|
| `aws-load-balancer-controller/` | eks/aws-load-balancer-controller | Ingress → ALB, TLS ACM | S2-02 |
| `keycloak/` | Keycloak (opérateur ou chart) | Serveur d'autorisation OIDC | S2-03 |
| `rabbitmq/` | RabbitMQ (opérateur ou chart) | Bus d'événements | S2-04 |
| `monitoring/` | prometheus-community/kube-prometheus-stack | Métriques, Grafana | S2-05 |
| `storage/` | Manifeste (pas de chart) | StorageClass `gp3` par défaut (pilote EBS CSI), appliquée par `scripts/session-start.sh` | S2-01 |
| `external-secrets/` | external-secrets/external-secrets | Synchronisation Secrets Manager → Secrets Kubernetes | S3-07 |
| `collector/` | Manifestes (pas de chart) | Namespace applicatif (Pod Security `restricted`), ALB partagé, Secret RDS, création des bases | S3-07 |

Tout s'installe avec **`./scripts/deploy-platform.sh`**, après `terraform apply` et `./scripts/session-start.sh`. Chaque dossier contient un `values.yaml` versionné (sans secret) et les étapes d'installation, réutilisées dans le protocole d'expérimentation.
