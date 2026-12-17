# web-app

Front-end de Collector.shop : React + TypeScript (Vite), i18n avec react-i18next, authentification OIDC (Authorization Code + PKCE) auprès de Keycloak.

## Responsabilités (périmètre POC)

- Catalogue public (sans authentification).
- Formulaire de publication d'un article (rôle vendeur).
- Paramétrage des centres d'intérêt et liste des notifications (rôle acheteur).

## Exécution

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement Vite (http://localhost:5173) ; `/api/catalog` et `/api/notifications` sont relayés vers les services locaux |
| `npm run build` | Vérification TypeScript puis build de production (`dist/`) |
| `npm test` / `npm run test:cov` | Tests Vitest + Testing Library, avec couverture (lcov) |
| `npm run lint` | ESLint (règles React Hooks) |

## Connexion en local

L'authentification (OIDC Authorization Code + PKCE S256, `oidc-client-ts`) se teste contre le Keycloak de `docker-compose.yml`, qui importe le realm `collector` au démarrage (redirections `http://localhost:5173/*`).

1. À la racine : `docker compose up -d keycloak`
2. `apps/web-app/scripts/set-local-passwords.sh` : saisir le mot de passe des comptes de démonstration (il n'est écrit nulle part ; à refaire si le conteneur est recréé)
3. `npm run dev -w @collector/web-app`, puis se connecter sur http://localhost:5173 avec `demo-seller`, `demo-buyer` ou `demo-admin`

`public/config.js` pointe sur `http://localhost:8080` ; adapter `keycloakUrl` si Keycloak écoute sur un autre port. Les rôles lus dans le jeton ne servent qu'à l'affichage : l'autorisation est faite par les API.

## Développer sans les API

`npm run dev:mock -w @collector/web-app` sert le front avec des API simulées par MSW (`src/mocks/`), conformes au client typé `src/api/`. La connexion reste réelle (Keycloak local). Les simulations et leur service worker sont exclus du build de production. `npm run dev` utilise les vrais services, relayés par le proxy Vite.

## Configuration d'exécution

Le front lit sa configuration dans `/config.js` au chargement (`src/config.ts`). Dans l'image, nginx génère ce fichier à partir des variables d'environnement du conteneur : changer d'URL ne demande pas de reconstruire l'image. Les valeurs par défaut sont **relatives**, car le front, les API et Keycloak sont servis par la même ALB, dont le nom DNS change à chaque session du Learner Lab.

| Variable | Défaut |
|---|---|
| `API_CATALOG_URL` | `/api/catalog` |
| `API_NOTIFICATIONS_URL` | `/api/notifications` |
| `KEYCLOAK_URL` | `/auth` |
| `KEYCLOAK_REALM` | `collector` |
| `KEYCLOAK_CLIENT_ID` | `web-app` |

Image : `docker build -f apps/web-app/Dockerfile .` depuis la racine. Servie par `nginx-unprivileged` (port 8080, non root), avec les en-têtes `X-Content-Type-Options`, `X-Frame-Options` et `Referrer-Policy`, et la sonde `/healthz`.

## Statut

Connexion OIDC PKCE (S3-01) et écrans métier en FR/EN (S3-05), développés contre des API simulées en attendant la fusion du back-end.
