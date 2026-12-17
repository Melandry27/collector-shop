# Expérimentation : Keycloak sur EKS (S2-03)

Critères visés : C1 (protocole), C2 (sécurité : authentification et autorisation), C5 (environnement managé). Essai du 15/12/2026 dans le Learner Lab (EKS 1.37, us-east-1).

## 1. Objectif et hypothèses

| # | Hypothèse | Verdict |
|---|---|---|
| H1 | L'opérateur Keycloak officiel déploie une instance reliée à RDS PostgreSQL 17 (TLS imposé) | Confirmée |
| H2 | Keycloak se place derrière le même ALB que le front (chemin `/auth`), TLS terminé par l'ALB | Confirmée, après un réglage de l'ordre des règles |
| H3 | Un realm versionné (sans secret) s'importe de façon reproductible | Confirmée |
| H4 | Le flux PKCE S256 est imposé au client public ; un client confidentiel obtient un jeton signé, vérifiable par la JWKS | Confirmée |

## 2. Environnement

Opérateur et Keycloak **26.8.2** (`quay.io/keycloak/keycloak:26.8.2`), PostgreSQL 17.9 (RDS db.t3.micro), 2 nœuds t3.medium, kubectl et kustomize intégrés, Node 24 pour le script de test.

## 3. Architecture

```mermaid
flowchart LR
  B[Navigateur<br/>PKCE S256] -->|HTTPS 443| ALB[ALB groupe collector]
  ALB -->|/auth, priorité 1| KC[Keycloak<br/>HTTP 8080, X-Forwarded-*]
  ALB -->|/*, priorité 2| FE[web-app]
  KC -->|JDBC, sslmode=require| RDS[(RDS PostgreSQL 17<br/>base keycloak)]
  OP[Opérateur Keycloak<br/>CR Keycloak, KeycloakRealmImport] --> KC
  API[catalog-service<br/>client catalog-api] -->|client credentials| KC
```

## 4. Étapes (voir `infra/platform/keycloak/README.md`)

1. `kubectl apply -k infra/platform/keycloak` : 4 CRD et opérateur 26.8.2.
2. Secret `keycloak-db` depuis Secrets Manager, puis Job `postgres:17-alpine` (`CREATE DATABASE keycloak`, `sslmode=require`).
3. CR `Keycloak` : 1 instance, `http-enabled`, `http-relative-path=/auth`, `proxy-headers=xforwarded`, `hostname=https://<dns>/auth`, `db-url-properties=?sslmode=require`, Ingress de l'opérateur désactivé ; Ingress ALB propre dans le groupe `collector`.
4. Realm `collector` : rôles `buyer`, `seller`, `admin` ; client public `web-app` (PKCE S256, redirections limitées à `https://<dns>/*`, direct access grants désactivés) ; client confidentiel `catalog-api` (client credentials) ; 3 utilisateurs de démo sans mot de passe dans le JSON. Mots de passe et secret client générés après l'import et rangés dans des Secrets Kubernetes.
5. Test : `docs/experimentation/keycloak-token.mjs`.

## 5. Résultats

| Mesure | Résultat |
|---|---|
| Installation de l'opérateur | 13 s pour l'application ; Ready après ajout de 2 CRD manquantes (voir difficultés) |
| Job `CREATE DATABASE` | réussi ; `ssl = on`, PostgreSQL 17.9 |
| Keycloak Ready (CR appliquée → condition Ready) | **68 s** |
| Import du realm | **1 min 17 s**, `Done=True`, `HasErrors=False` |
| Découverte OIDC via l'ALB | `issuer = https://<dns>/auth/realms/…` ; `code_challenge_methods_supported = plain,S256` |
| Client `web-app`, grant mot de passe | refusé (HTTP 400) |
| Client `web-app`, requête sans PKCE | refusée : `Missing parameter: code_challenge_method` |
| Client `web-app`, redirection hors périmètre | refusée (HTTP 400) |
| Jeton `catalog-api` | obtenu en 604 ms ; signature RS256 vérifiée avec la JWKS ; `iss`, `exp`, `azp` corrects ; jeton altéré rejeté |
| Front et Keycloak sur un seul ALB | oui (règles : `/auth` priorité 1, `/*` priorité 2) |

**PKCE validé dans le navigateur (Chrome, certificat auto-signé accepté)** : flux Authorization Code + PKCE S256 complet (redirection 302, code, échange contre un jeton) et connexion de `demo-seller` sur `https://<dns>/auth/realms/collector/account`. La console du compte a d'abord répondu 401 (voir difficultés) ; après correction, le jeton d'exemple de chaque utilisateur de démo porte `aud = account` et `resource_access.account`, avec le rôle métier conservé.

## 6. Difficultés rencontrées

| Difficulté | Cause | Solution |
|---|---|---|
| Opérateur en `CrashLoopBackOff` | L'opérateur 26.8.2 attend les CRD `KeycloakOIDCClient` et `KeycloakSAMLClient` (`v2alpha1`), absentes de mon premier kustomize | Ajout des deux fichiers de CRD de la même version ; redémarrage de l'opérateur |
| `/auth` renvoyait la page du front | Dans un groupe d'ALB, la règle `/*` du front (priorité 1, ordre alphabétique des Ingress) passait avant `/auth` | Annotation `group.order` : Keycloak 10, front 100 ; règles recréées (`/auth` priorité 1) |
| Avertissement « migrate to v2beta1 » | `v2alpha1` est dépréciée | `v2beta1` (servie par les CRD) utilisée pour `Keycloak` et `KeycloakRealmImport` |
| Console du compte : 401 sur `/auth/realms/collector/account/*` (`supportedLocales`, `?userProfileMetadata=true`) | Les utilisateurs importés n'avaient que leur rôle métier : sans `default-roles-collector` (qui contient `view-profile` et `manage-account`), l'audience `account` est absente du jeton | `default-roles-collector` ajouté aux `realmRoles` des 3 utilisateurs dans `collector-realm.json` (en plus de `seller`, `buyer`, `admin`). Correction appliquée en direct par l'API d'administration (role-mappings) puis contrôlée avec un jeton d'exemple (`evaluate-scopes/generate-example-access-token`) : `aud = account` pour les 3 utilisateurs |
| Mots de passe de démo | Interdits dans le JSON du dépôt | Générés après l'import par l'API d'administration (`set-demo-secrets.sh`), rangés dans un Secret |

## 7. Limites

Une seule instance, sans haute disponibilité ; base sur l'instance RDS partagée ; certificat auto-signé ; administrateur initial temporaire ; session de 4 h, tout est recréé à chaque session (realm réimporté). Le secret du client `catalog-api` est régénéré à chaque import. **Marge mémoire** : le Job d'import demande environ 1 Gi ; une fois la pile de monitoring installée (requests mémoire à 63 % et 80 % des nœuds), un import de realm de test est resté `Pending` (`2 Insufficient memory`). Le correctif du JSON a donc été contrôlé en direct, mais pas par un nouvel import ; à rejouer au prochain démarrage de session, avant d'installer le monitoring.

## 8. Décision et comparaison

**Adopté : Keycloak via l'opérateur officiel.**

- **Opérateur plutôt que codecentric/keycloakx** : l'opérateur est maintenu par le projet Keycloak et expose des ressources déclaratives (`Keycloak`, `KeycloakRealmImport`) versionnables ; le chart communautaire encapsule l'image sans ces CRD. Il suit aussi la décision du projet d'éviter les charts Bitnami.
- **Amazon Cognito** (non testé dans cet essai) : service managé, sans pod ni base à exploiter, mais rôles portés par des groupes, personnalisation limitée, dépendance forte à AWS. Keycloak reste portable, maîtrisé par l'équipe et conforme au besoin de rôles acheteur, vendeur et admin ; Cognito est une alternative à étudier en cible si l'exploitation devient un frein.
