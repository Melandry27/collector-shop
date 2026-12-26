# Collector.shop

POC de la plateforme Collector.shop : vente d'objets de collection entre particuliers (commission de 5 % par transaction).

Projet réalisé dans le cadre du bloc « Superviser et assurer le développement des applications logicielles » (MAALSI), rôle Lead Developer.

[![CI](https://github.com/Melandry27/collector-shop/actions/workflows/ci.yml/badge.svg)](https://github.com/Melandry27/collector-shop/actions/workflows/ci.yml)
[![CD](https://github.com/Melandry27/collector-shop/actions/workflows/cd.yml/badge.svg)](https://github.com/Melandry27/collector-shop/actions/workflows/cd.yml)
[![Quality Gate](https://sonarcloud.io/api/project_badges/measure?project=Melandry27_collector-shop&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=Melandry27_collector-shop)
[![Coverage](https://sonarcloud.io/api/project_badges/measure?project=Melandry27_collector-shop&metric=coverage)](https://sonarcloud.io/summary/new_code?id=Melandry27_collector-shop)

## Fonctionnalité métier du POC

Un vendeur publie un article avec des photos. Un contrôle automatique l'accepte, le refuse avec un motif ou le place en revue manuelle. À la publication, les acheteurs dont un centre d'intérêt correspond reçoivent une notification.

```mermaid
flowchart LR
  V([Vendeur]) -->|photos, URL pré-signée| S3[(S3)]
  V -->|article| CAT[catalog-service<br/>contrôle automatique]
  CAT --> DB1[(PostgreSQL<br/>catalog)]
  CAT -->|article.publie| MQ{{RabbitMQ}}
  MQ --> NOT[notification-service]
  NOT --> DB2[(PostgreSQL<br/>notification)]
  A([Acheteur]) -->|centres d'intérêt| NOT
  NOT -->|notification| A
  KC[Keycloak] -.->|jetons, rôles| V & A
```

## Stack

| Couche | Choix |
|---|---|
| Front-end | React + TypeScript (Vite), react-i18next |
| Back-end | NestJS (Node.js 24, TypeScript) |
| Données | PostgreSQL (Amazon RDS) |
| Messagerie | RabbitMQ |
| Identité | Keycloak (OIDC, rôles acheteur / vendeur / admin) |
| Hébergement | AWS EKS, ECR, RDS, S3 (photos), Secrets Manager, ALB + ACM |
| IaC | Terraform, Helm |
| CI/CD | GitHub Actions, SonarCloud, Trivy, gitleaks, OWASP ZAP |
| Tests | Vitest, Supertest, Testcontainers, k6, OWASP ZAP |
| Observabilité | Prometheus, Grafana |

## Structure du dépôt

```
collector-shop/
├── apps/
│   ├── web-app/               # React (Vite)
│   ├── catalog-service/       # NestJS : catalogue, contrôle automatique, événements
│   └── notification-service/  # NestJS : centres d'intérêt, notifications
├── packages/
│   ├── contracts/             # Types des événements RabbitMQ partagés
│   └── nest-common/           # Briques NestJS partagées : configuration HTTP, métriques Prometheus
├── infra/
│   ├── terraform/             # VPC, EKS, ECR, RDS, Secrets Manager, IAM
│   ├── platform/              # ALB controller, Keycloak, RabbitMQ, External Secrets, monitoring
│   └── helm/                  # Chart commun des 3 composants et valeurs de chacun
├── tests/
│   ├── acceptance/            # Scénarios Gherkin, les deux services ensemble
│   ├── load/                  # k6
│   └── security/              # OWASP ZAP
├── docs/                      # Architecture, ADR, processus, backlog, protocole, remédiation
├── scripts/                   # Session AWS, déploiement, smoke test, test de charge
├── .github/                   # CI, Dependabot, modèle de PR
└── docker-compose.yml         # PostgreSQL, RabbitMQ, Keycloak, stockage S3 (RustFS) en local
```

## Exécuter en local

Prérequis : Node.js 24 (`nvm use`), Docker, Git, `jq`.

**1. Préparer** (une fois)

```bash
npm ci
cp .env.example .env                # puis changer les mots de passe
docker compose up -d                # PostgreSQL, RabbitMQ, Keycloak, S3 (RustFS)
npm run build                       # paquets partagés, dont dépendent les services
./apps/web-app/scripts/set-local-passwords.sh    # mots de passe des comptes de démonstration
```

Les bases `catalog` et `notification` sont créées au premier démarrage de PostgreSQL. Sur un volume plus ancien : `docker compose exec postgres psql -U collector -d collector -c "CREATE DATABASE catalog" -c "CREATE DATABASE notification"`.

**2. Lancer** (un terminal par commande, à la racine)

```bash
set -a; source .env; set +a; npm run start:dev -w @collector/catalog-service
set -a; source .env; set +a; npm run start:dev -w @collector/notification-service
npm run dev -w @collector/web-app
```

| Adresse | Contenu |
|---|---|
| http://localhost:5173 | Application |
| http://localhost:3000/api/catalog/docs | API du catalogue (OpenAPI) |
| http://localhost:3001/api/notifications/docs | API des notifications (OpenAPI) |
| http://localhost:8080 | Keycloak |
| http://localhost:15672 | Gestion de RabbitMQ |

Sondes et métriques de chaque service, hors préfixe : `/health`, `/health/live`, `/metrics`.

**3. Essayer le parcours**

1. `demo-buyer` coche « Monnaies » dans ses centres d'intérêt.
2. Dans une fenêtre privée, `demo-seller` publie une pièce avec une photo et un numéro de téléphone dans la description : l'article est refusé, avec le motif.
3. Il corrige la description : l'article est en vente.
4. `demo-buyer` voit la notification.

Le front seul, avec des données simulées : `npm run dev:mock -w @collector/web-app`.

## Tester

| Commande | Contenu | Prérequis |
|---|---|---|
| `npm run lint && npm run typecheck` | Style et typage | `npm run build` |
| `npm test` | Tests unitaires, d'intégration et de composants | Docker |
| `npm run test:acceptance` | Un test par scénario Gherkin, sur les deux services réels | Docker, `npm run build` |
| `./scripts/load-test.sh` | Charge, montée en charge et perte d'un pod ([détail](tests/load/README.md)) | Session AWS |
| Workflow CD, job `zap` | Analyse dynamique ([détail](tests/security/README.md)) | Session AWS |

## Déployer sur AWS

Le POC tourne dans un AWS Academy Learner Lab : l'infrastructure est créée au début de chaque session et détruite à la fin ([ADR-0004](docs/adr/0004-learner-lab.md)). Compter environ 15 minutes pour Terraform, puis l'installation de la plateforme.

```bash
./scripts/session-start.sh --github-secrets                          # identité, state, secrets de la CI
terraform -chdir=infra/terraform/environments/dev plan -var node_instance_type=t3.large -out tfplan
terraform -chdir=infra/terraform/environments/dev apply tfplan
./scripts/session-start.sh                                           # kubectl
./scripts/deploy-platform.sh                                         # ALB, secrets, Keycloak, RabbitMQ, monitoring
gh workflow run cd.yml --ref main                                    # images, déploiement, smoke test, ZAP

./scripts/session-end.sh                                             # toujours, avant de s'arrêter
terraform -chdir=infra/terraform/environments/dev destroy
```

Le socle (state, dépôts ECR, bucket des photos) se crée une seule fois : [infra/terraform](infra/terraform/README.md). Détail du déploiement et diagnostic : [infra/helm](infra/helm/README.md).

Comptes de démonstration : `demo-seller`, `demo-buyer`, `demo-admin`. Leurs mots de passe sont générés à chaque session et rangés dans le cluster : [infra/platform/keycloak](infra/platform/keycloak/README.md).

## Conventions

Voir [CONTRIBUTING.md](CONTRIBUTING.md) : Conventional Commits, nommage des branches, pull requests, définition de fini.

## Documentation

| Sujet | Document |
|---|---|
| Architecture et décisions | [architecture](docs/architecture/README.md), [ADR](docs/adr) |
| Protocole d'expérimentation | [experimentation](docs/experimentation/README.md) |
| Besoins et critères d'acceptation | [user stories](docs/backlog/user-stories.md) |
| Pipeline, tests, indicateurs, DevSecOps, compétences | [process](docs/process/README.md) |
| Analyse de sécurité et plan de remédiation | [remediation](docs/remediation/README.md) |
