# notification-service

Service NestJS responsable des notifications.

## Responsabilités

- Centres d'intérêt de l'acheteur : les catégories du catalogue dont il veut être notifié (US-06).
- Consommation idempotente de `article.publie` et création des notifications in-app pour les acheteurs intéressés, sauf le vendeur (US-04).
- Envoi d'e-mails : hors POC.

## Interfaces

Préfixe `/api/notifications` ; contrat OpenAPI sur `/api/notifications/docs`.

| Méthode et route | Accès | Rôle |
|---|---|---|
| `GET /me/interests` | acheteur | `{ categoryIds }` |
| `PUT /me/interests` | acheteur | Remplace l'ensemble (`{ categoryIds }`, 20 au plus, identifiants de `GET /api/catalog/categories`) |
| `GET /me/notifications` | acheteur | 50 dernières notifications : `[{ id, articleId, title, priceCents, createdAt, read }]` |
| `POST /me/notifications/:id/read` | acheteur | 204 ; 404 si la notification n'est pas la sienne |
| Événement consommé | — | `article.publie` v1, file durable `collector.events.notification-service.article.publie` ; messages non conformes dans `….dead-letter` |
| Données | — | PostgreSQL, base `notification` : `interest`, `notification`, `processed_event` |
| Observabilité | public | `/health` (readiness, PostgreSQL), `/health/live`, `/metrics` : `notification_events_total{result}`, `notification_created_total`, `rabbitmq_connected` |

### Traitement de `article.publie`

1. Contrôle du contrat (`src/events/article-publie.parser.ts`) : un message non conforme part dans la file des messages morts, sans nouvel essai.
2. Dans une transaction : insertion de `eventId` dans `processed_event` (`ON CONFLICT DO NOTHING`). Si l'événement a déjà été traité, rien d'autre ne se passe : livraison au moins une fois, effet une seule fois.
3. Même transaction, une seule requête : une notification par acheteur dont un centre d'intérêt est la catégorie de l'article, vendeur exclu (index unique acheteur + article).
4. Acquittement du message après validation de la transaction. Une erreur passagère (base indisponible) remet le message en file après 1 s.

## Exécution

| Commande | Rôle |
|---|---|
| `npm run start:dev` | Démarrage avec rechargement (port 3001) |
| `npm run build` puis `npm start` | Build (`dist/`) et démarrage compilé ; les migrations s'appliquent au démarrage |
| `npm test` / `npm run test:cov` | Tests unitaires et d'intégration, avec couverture (lcov) |
| `npm run test:unit` / `npm run test:int` | Unitaires seuls / intégration seule |
| `npm run lint` | ESLint |

Les tests d'intégration démarrent l'application complète sur PostgreSQL 17 et RabbitMQ 4 (Testcontainers, ou `TEST_DB_HOST`… et `TEST_RABBITMQ_URL`) et publient de vrais messages sur l'exchange.

Image : `docker build -f apps/notification-service/Dockerfile --build-arg APP_VERSION=$(git rev-parse HEAD) .` depuis la racine (multi-étapes, utilisateur `node` non root, dépendances de production uniquement).

## Configuration

Variables d'environnement validées au démarrage (`src/config/environment.ts`) : une valeur invalide arrête le service.

| Variable | Défaut | Rôle |
|---|---|---|
| `PORT` | `3001` | Port HTTP |
| `API_PREFIX` | `api/notifications` | Préfixe des routes métier, aligné sur le chemin routé par l'ALB (qui ne réécrit pas l'URL) |
| `APP_VERSION` | `dev` | Version déployée, renvoyée par `GET /api/notifications` (SHA du commit, injecté au build de l'image) |
| `OIDC_ISSUER` / `OIDC_JWKS_URI` | realm local | Émetteur des jetons et clés publiques de Keycloak |
| `DB_*`, `RABBITMQ_URL`, `RABBITMQ_EXCHANGE` | voir `packages/nest-common` | PostgreSQL (base `notification` par défaut) et RabbitMQ |

## Statut

- S2-07 : squelette NestJS 12 (ESM), sondes, métriques.
- S3-01 : authentification par jeton Keycloak.
- S3-04 : centres d'intérêt, consommateur idempotent de `article.publie`, notifications in-app.
