# catalog-service

Service NestJS responsable du catalogue.

## Responsabilités

- Catégories (création réservée à l'admin), boutiques d'un vendeur, articles.
- Soumission d'un article, contrôle automatique (champs obligatoires, photos, coordonnées interdites, prix anormal), publication ou refus avec motif.
- Historique des prix.
- Publication des événements `article.publie` et `article.prix_modifie` sur RabbitMQ.

## Interfaces

Préfixe `/api/catalog` ; contrat OpenAPI servi par le service sur `/api/catalog/docs` (JSON : `/api/catalog/docs-json`).

| Méthode et route | Accès | Rôle |
|---|---|---|
| `GET /categories` | public | Catégories (formulaire de publication, centres d'intérêt) |
| `GET /articles?categoryId=&page=&pageSize=` | public | Articles publiés, les plus récents d'abord, sans données du vendeur (US-05) |
| `GET /articles/:id` | public | Détail d'un article publié ; 404 sinon |
| `POST /photos/upload-urls` | vendeur | URL pré-signée d'envoi direct vers S3 : JPEG, PNG ou WebP de 5 Mo au plus, type, taille et étiquette `status=pending` signés ; 400 hors règles |
| `POST /articles` | vendeur | Soumission d'un article (0 à 5 photos de ce vendeur) ; 201 `{ id, status, reasons }` |
| `GET /me/articles` | vendeur | Articles du vendeur connecté, avec statut et motifs |
| `GET /me/articles/:id` | vendeur | Article complet (description, catégorie, prix, `photoKeys`, motifs) pour le formulaire de correction ; 404 si inexistant ou d'un autre vendeur |
| `PUT /me/articles/:id` | vendeur | Correction et nouvelle soumission d'un article `REFUSED` (même corps que `POST /articles`) : contrôle rejoué, 200 `{ id, status, reasons }` ; 409 si l'article n'est pas refusé |
| Événements émis | — | `article.publie` (article publié), `article.refuse` (motifs) : écrits dans la table `outbox_event` dans la transaction de l'article, publiés sur l'exchange `collector.events` par le relais de l'outbox (S3-04) |
| Données | — | PostgreSQL : `category`, `shop`, `article`, `article_photo`, `price_history`, `outbox_event` (migrations TypeORM) |
| Métriques métier | public | `catalog_article_control_total{status}`, `catalog_article_control_reasons_total{reason}`, `catalog_outbox_pending_events`, `catalog_outbox_published_total`, `rabbitmq_connected` sur `/metrics` |
| Observabilité | public | `/health` (readiness, PostgreSQL compris), `/health/live`, `/metrics` |

Erreurs : 400 `{ message: [...] }` (requête invalide, champ inattendu, catégorie inconnue, photo d'un autre vendeur ou déjà utilisée), 401 (jeton absent ou invalide), 403 (rôle insuffisant), 404.

## Exécution

| Commande | Rôle |
|---|---|
| `npm run start:dev` | Démarrage avec rechargement (port 3000) |
| `npm run build` puis `npm start` | Build (`dist/`) et démarrage compilé ; les migrations s'appliquent au démarrage |
| `npm test` / `npm run test:cov` | Tests unitaires et d'intégration, avec couverture (lcov) |
| `npm run test:unit` / `npm run test:int` | Unitaires seuls / intégration seule |
| `npm run migration:run` / `migration:revert` | Migrations à la main (après `npm run build`), si `DB_MIGRATIONS=skip` |
| `npm run lint` | ESLint |

Les tests d'intégration (`*.int-spec.ts`) démarrent l'application complète sur PostgreSQL 17 et RabbitMQ 4 lancés par Testcontainers (Docker requis), avec une base et un exchange neufs par fichier. Sans Docker, désigner des serveurs existants : `TEST_DB_HOST`, `TEST_DB_PORT`, `TEST_DB_USER`, `TEST_DB_PASSWORD`, `TEST_RABBITMQ_URL`. Seuls la JWKS de Keycloak et la lecture des photos dans S3 sont simulées.

Image : `docker build -f apps/catalog-service/Dockerfile --build-arg APP_VERSION=$(git rev-parse HEAD) .` depuis la racine (multi-étapes, utilisateur `node` non root, dépendances de production uniquement).

## Configuration

Variables d'environnement validées au démarrage (`src/config/environment.ts`) : une valeur invalide arrête le service.

| Variable | Défaut | Rôle |
|---|---|---|
| `PORT` | `3000` | Port HTTP |
| `API_PREFIX` | `api/catalog` | Préfixe des routes métier, aligné sur le chemin routé par l'ALB (qui ne réécrit pas l'URL) |
| `APP_VERSION` | `dev` | Version déployée, renvoyée par `GET /api/catalog` (SHA du commit, injecté au build de l'image) |
| `OIDC_ISSUER` / `OIDC_JWKS_URI` | realm local | Émetteur des jetons Keycloak et adresse de ses clés publiques (voir `packages/nest-common`) |
| `DB_*`, `RABBITMQ_URL`, `RABBITMQ_EXCHANGE` | voir `packages/nest-common` | PostgreSQL (base `catalog` par défaut) et RabbitMQ |
| `OUTBOX_POLL_INTERVAL_MS` | `1000` | Intervalle de relève de l'outbox par le relais |
| `S3_BUCKET_PHOTOS`, `S3_REGION` | `collector-photos`, `us-east-1` | Bucket privé des photos |
| `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` | — | RustFS en local uniquement ; absents sur EKS (droits du nœud, LabRole) |
| `PHOTO_UPLOAD_URL_TTL_SECONDS` / `PHOTO_DOWNLOAD_URL_TTL_SECONDS` | `300` / `900` | Validité des URL pré-signées d'envoi et de lecture |

## Statut

- S2-07 : squelette NestJS 12 (ESM), sondes, métriques.
- S3-01 : authentification par jeton Keycloak (`@collector/nest-common`).
- S3-02 : modèle de données, migrations, URL pré-signées, API de publication et catalogue public.
- S3-03 : contrôle automatique à la soumission (`src/control/control-rules.ts`, seuils dans `CONTROL_RULES`) et outbox des événements.
- S3-04 : relais de l'outbox vers RabbitMQ (`src/outbox/outbox-relay.service.ts`).

## Relais de l'outbox (US-03)

Toutes les `OUTBOX_POLL_INTERVAL_MS`, le relais lit au plus 50 événements en attente (`FOR UPDATE SKIP LOCKED` : plusieurs réplicas sans doublon de lot), les publie dans l'ordre de création avec confirmation du broker, puis les marque publiés. En cas d'échec, `attempts` augmente et le lot s'arrête (l'ordre est conservé). RabbitMQ indisponible : l'API continue d'accepter les articles, les événements attendent en base (`catalog_outbox_pending_events`) et partent à la reconnexion. Livraison au moins une fois : `notification-service` dédoublonne par `eventId`.

## Contrôle automatique

Règles de `docs/backlog/user-stories.md`, section 2, appliquées de façon synchrone à `POST /articles` :

1. Les photos sont lues dans S3 (HeadObject) **avant** la transaction : aucun appel réseau pendant qu'elle est ouverte.
2. Règles de refus, toutes évaluées (les motifs se cumulent) : `MISSING_PHOTO` (aucune photo, objet absent, type ou taille hors règles), `CONTACT_INFO_IN_DESCRIPTION` (e-mail, numéro français ou international), `ABNORMAL_PRICE` (hors 1 à 1 000 000 centimes).
3. Sans refus : `MANUAL_REVIEW` si le prix dépasse strictement 10 fois la médiane des articles publiés de la catégorie, à partir de 5 articles publiés.
4. Dans une seule transaction : article avec sa décision, photos, historique de prix et événement de l'outbox (`article.publie` ou `article.refuse` ; aucun en revue manuelle). Si l'événement ne peut pas être écrit, rien n'est enregistré.

Limite connue : les coordonnées écrites en toutes lettres (« arobase », « zéro six ») ne sont pas détectées (V2).
