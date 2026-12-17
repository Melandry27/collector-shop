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

`AuthModule.forRootAsync()` vérifie les jetons d'accès Keycloak (OIDC) et enregistre un guard global :

- **toute route est protégée par défaut** (401 sans jeton valide) ; `@Public()` ouvre une route (catalogue, sondes, `/metrics`) ;
- `@Roles(Role.Seller)` exige un rôle du realm (`realm_access.roles`), sinon 403 ;
- `@CurrentUser()` injecte `{ id, username, roles }` (`id` = claim `sub`).

Vérifications : signature RS256 avec la JWKS du realm (mise en cache par `jose`), émetteur (`OIDC_ISSUER`), expiration (tolérance de 5 s). Les messages d'erreur restent génériques.

| Variable | Local | EKS |
|---|---|---|
| `OIDC_ISSUER` | `http://localhost:8080/realms/collector` | `https://<DNS de l'ALB>/auth/realms/collector` (URL vue par le navigateur) |
| `OIDC_JWKS_URI` | (déduite de l'émetteur) | adresse interne de Keycloak, par exemple `http://keycloak-service.keycloak:8080/auth/realms/collector/protocol/openid-connect/certs` : les pods ne font pas confiance au certificat auto-signé de l'ALB |
