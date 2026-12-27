# @collector/nest-common

Briques NestJS partagées par `catalog-service` et `notification-service`. Elles sont regroupées ici plutôt que copiées dans chaque service, pour éviter la duplication de code suivie par SonarCloud (indicateur IQ2).

## `configureApp(app, { apiPrefix })`

- Préfixe des routes métier (par exemple `api/catalog`) : l'ALB route par chemin sans réécrire l'URL, le service doit donc répondre sous ce préfixe.
- Routes techniques hors préfixe : `/health` (sondes Kubernetes) et `/metrics` (Prometheus).
- En-tête `X-Powered-By` désactivé, arrêt propre sur `SIGTERM`.

## `MetricsModule.forRoot({ serviceName })` (story technique ST-01, indicateur IQ4)

- `GET /metrics` : métriques au format Prometheus, avec le libellé `service` sur chaque série.
- Métriques par défaut de Node.js (processus, mémoire, boucle d'événements) via `prom-client`.
- `http_request_duration_seconds` : histogramme de durée des requêtes HTTP, libellés `method`, `route` (chemin déclaré, pas l'URL brute, pour borner la cardinalité) et `status_code`.

```ts
@Module({ imports: [MetricsModule.forRoot({ serviceName: 'catalog-service' })] })
export class AppModule {}
```

## Authentification (S3-01)

`AuthModule.forRootFromConfig()` (ou `forRootAsync()`) vérifie les jetons d'accès Keycloak (OIDC) et enregistre un guard global :

- **toute route est protégée par défaut** (401 sans jeton valide) ; `@Public()` ouvre une route (catalogue, sondes, `/metrics`) ;
- `@Roles(Role.Seller)` exige un rôle du realm (`realm_access.roles`), sinon 403 ;
- `@CurrentUser()` injecte `{ id, username, roles }` (`id` = claim `sub`).

Vérifications : signature RS256 avec la JWKS du realm (mise en cache par `jose`), émetteur (`OIDC_ISSUER`), expiration (tolérance de 5 s). Les messages d'erreur restent génériques.

| Variable | Local | EKS |
|---|---|---|
| `OIDC_ISSUER` | `http://localhost:8080/realms/collector` | `https://<DNS de l'ALB>/auth/realms/collector` (URL vue par le navigateur) |
| `OIDC_JWKS_URI` | (déduite de l'émetteur) | adresse interne de Keycloak, par exemple `http://keycloak-service.keycloak:8080/auth/realms/collector/protocol/openid-connect/certs` : les pods ne font pas confiance au certificat auto-signé de l'ALB |

## Démarrage et contrat OpenAPI

`bootstrapService(AppModule, { title, description })` applique `configureApp`, publie le contrat OpenAPI (`configureOpenApi`) sur `/<préfixe>/docs` (JSON : `/<préfixe>/docs-json`) et écoute sur `PORT`. Le `ValidationPipe` global de `configureApp` refuse en 400 les requêtes non conformes aux DTO et les champs non déclarés (pas d'affectation de masse).

## Sondes : `HealthModule`

- `/health/live` (liveness) : le processus répond.
- `/health` (readiness) : PostgreSQL répond (`SELECT 1`, 1,5 s au plus), sinon 503 et le pod sort du Service.
- RabbitMQ n'en fait **pas** partie : sa panne ne doit pas couper l'API (l'outbox et les files durables absorbent l'indisponibilité). Elle est suivie par la métrique `rabbitmq_connected`.

## PostgreSQL : `DatabaseModule.forRootFromConfig({ entities, migrations })`

Une base par service sur la même instance RDS (`DB_NAME` : `catalog`, `notification`). Le schéma n'évolue que par migrations (`synchronize: false`).

| Variable | Défaut | Rôle |
|---|---|---|
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | `localhost`, `5432`, `collector`, vide, selon le service | Connexion (sur EKS : secret synchronisé depuis Secrets Manager) |
| `DB_SSL_MODE` | `disable` | `disable`, `require` (TLS sans vérification du certificat : POC sur RDS) ou `verify-full` (cible, avec `DB_SSL_CA_FILE`) |
| `DB_POOL_MAX` | `10` | Connexions PostgreSQL au plus par pod |
| `DB_MIGRATIONS` | `run` | `run` : au démarrage ; `skip` : lancées à part (Job Helm) |

## RabbitMQ : `RabbitMqModule.forRootFromConfig()` et `RabbitMqClient`

- Reconnexion automatique (option `recovery` d'amqplib 2.4, délai exponentiel de 0,5 à 10 s) ; le service démarre même si RabbitMQ est absent.
- `publish({ routingKey, messageId, body })` : message persistant, JSON, **confirmé par le broker** (publisher confirms) ; lève `RabbitMqUnavailableError` hors connexion.
- `consume({ queue, routingKeys, handler })`, à appeler dans `onModuleInit` : file durable `<exchange>.<queue>` liée à l'exchange topic, acquittement après traitement (livraison au moins une fois : le consommateur doit être idempotent). Un `InvalidMessageError` envoie le message dans `<exchange>.<queue>.dead-letter` ; toute autre erreur le remet en file après 1 s.
- Variables : `RABBITMQ_URL` (`amqp://…`, identifiants compris ; sur EKS, secret du RabbitMQ Cluster Operator) et `RABBITMQ_EXCHANGE` (`collector.events`).

## Tests

`npm test` lance les tests unitaires et les tests d'intégration du client RabbitMQ contre un vrai broker (Testcontainers ; sans Docker : `TEST_RABBITMQ_URL=amqp://…`).

