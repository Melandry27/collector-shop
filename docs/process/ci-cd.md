# Pipeline CI/CD

Carte S1-05. Critère visé : **C4** (processus CI/CD schématisé, conforme, implémenté dans le POC).

Outil : GitHub Actions. Les indicateurs IQ1 à IQ4 sont définis dans [indicateurs-qualite.md](indicateurs-qualite.md), les mesures de sécurité dans [devsecops.md](devsecops.md).

## 1. Vue d'ensemble : du commit à l'environnement déployé

```mermaid
flowchart TD
  dev([Commit local]) --> hook[Hook husky<br/>commitlint]
  hook --> push[git push sur une branche]
  push --> pr[Pull request vers main]

  subgraph PR[Workflow CI sur pull request]
    direction TB
    cl[commitlint<br/>messages de la PR]
    gl[gitleaks<br/>secrets]
    lint[Lint]
    ut[Tests unitaires<br/>+ couverture lcov]
    sq[SonarCloud<br/>quality gate]
    cq[CodeQL<br/>SAST, configuration par défaut GitHub]
    it[Tests d'intégration et d'acceptation<br/>Supertest + Testcontainers]
    bld[Build des images Docker]
    tv[Trivy<br/>images + dépendances]
    lint --> ut --> sq
    ut --> it --> bld --> tv
  end

  pr --> cl & gl & lint & cq
  sq --> okpr{Toutes les<br/>vérifications OK ?}
  cl --> okpr
  gl --> okpr
  cq --> okpr
  tv --> okpr
  okpr -->|non| fix[Correction sur la branche]
  fix --> push
  okpr -->|oui| merge[Fusion en squash sur main]

  subgraph MAIN[Workflow CD sur main]
    direction TB
    bldm[Rebuild des images<br/>depuis le commit de main]
    tvm[Trivy sur les images<br/>bloquant]
    ecr[Push dans ECR<br/>tag = SHA du commit de main]
    helm[Déploiement Helm sur EKS<br/>--atomic --wait]
    smoke[Smoke test HTTPS<br/>version, catalogue, 401]
    zap[OWASP ZAP baseline]
    k6[k6<br/>optionnel, déclenchement manuel]
    bldm --> tvm --> ecr --> helm --> smoke --> zap
    smoke -.-> k6
  end

  merge --> bldm
  helm -. échec : retour arrière automatique .-> fixmain[Correctif via nouvelle PR]
  zap --> rep[(Rapports : SARIF, HTML)]
  k6 --> rep
  smoke --> prod([Environnement EKS Learner Lab])
```

Deux chemins de décision coexistent :

- **avant la fusion**, tout contrôle rouge empêche la fusion (protection de la branche `main`) ;
- **après la fusion**, un échec de build, de scan Trivy ou de déploiement déclenche le retour arrière Helm ; un échec du smoke test ou de ZAP signale une version à corriger par une nouvelle PR (pas de commit direct sur `main`).

## 2. Déclencheurs

| Événement | Workflow | Contenu |
|---|---|---|
| `pull_request` | `ci.yml` | Étapes de la section 3.1 |
| `push` sur `main` | `ci.yml`, puis `cd.yml` déclenché par la fin de la CI (`workflow_run`, seulement si elle est verte) | Contrôles de la PR rejoués, puis étapes de la section 3.2 |
| PR, push sur `main`, hebdomadaire | CodeQL, **configuration par défaut de GitHub** (aucun fichier workflow dans le dépôt) | Analyse CodeQL des langages `actions` et `javascript-typescript`, plus une analyse planifiée chaque semaine |
| `workflow_dispatch` | `cd.yml`, `load-test.yml` | Déploiement manuel ; test de charge k6 et de disponibilité à la demande |
| Dependabot | `dependabot.yml` | PR de mise à jour (npm, GitHub Actions, Docker, Terraform) passant par le même pipeline |

## 3. Étapes détaillées

Les colonnes « Bloque » indiquent ce qui fait échouer l'étape et donc empêche la progression. La colonne « Indicateurs » renvoie aux fiches IQ1 à IQ4.

### 3.1 Sur pull request

| # | Étape | Déclencheur | Ce qui bloque | Indicateurs alimentés | État |
|---|---|---|---|---|---|
| 1 | **commitlint** (hook husky en local, job CI sur la plage de commits de la PR) | Commit, PR | Message hors Conventional Commits ou scope non autorisé | Hygiène de l'historique (IQ2, indirect) | **En place** (job `commitlint`, vérification requise depuis S2-08) |
| 2 | **gitleaks** | PR, push sur `main` | Tout secret détecté dans les commits | IQ3 | **En place** (job `secrets-scan`, vérification requise) |
| 3 | **Lint** (`npm run lint`) | PR | Erreur de lint | IQ2 | **En place** (job `lint-test-build`), sur tous les espaces de travail depuis S2-07 |
| 4 | **Tests unitaires** avec couverture (`npm test`, Vitest `--coverage`) | PR | Un test échoue | IQ1 | **En place** : `npm run test:cov` produit un `coverage/lcov.info` par espace de travail, transmis au job `sonarcloud` (S2-08) |
| 5 | **SonarCloud**, quality gate | PR | Couverture du nouveau code < 80 %, note de maintenabilité < A, duplication > 3 %, point sensible non revu | IQ1, IQ2, IQ3 (SAST) | **En place** (job `sonarcloud`, S2-08) : `sonar-project.properties`, `-Dsonar.qualitygate.wait=true` ; échoue avec un message explicite si `SONAR_TOKEN` manque |
| 6 | **CodeQL** | PR, push sur `main`, hebdomadaire | Aucun blocage aujourd'hui : les alertes apparaissent dans l'onglet Security, mais CodeQL n'est pas une vérification requise de `main` (voir section 5) | IQ3 | **En place** (configuration par défaut de GitHub) |
| 7 | **Tests d'intégration et d'acceptation** : intégration de chaque service (Supertest, PostgreSQL et RabbitMQ par Testcontainers) ; acceptation des deux services ensemble, un test par scénario Gherkin (`npm run test:acceptance`, avec S3 simulé) | PR, push sur `main` | Un test échoue | Preuve de non-régression (critère C7) | **En place** : intégration dans `lint-test-build` (comptée dans la couverture), acceptation dans le job `integration-tests` avec rapport de recette (S3-06) |
| 8 | **Build des images** Docker (un `Dockerfile` par service, multi-étapes, utilisateur non root) | PR | Échec de build | IQ3 (surface de l'image) | **En place** (job `images`, matrice des 3 applications, S2-08) : image construite, jamais poussée |
| 9 | **Trivy** : images et dépendances (`--severity CRITICAL,HIGH --ignore-unfixed --exit-code 1`) ; configuration Terraform et Helm (`trivy config`) | PR | CRITICAL ou HIGH avec correctif disponible | IQ3 | **En place** (S2-08) : images (job `images`, rapport SARIF complet dans l'onglet Security + passe bloquante) ; `trivy config` sur `infra/` (job `trivy-config`), écarts du Learner Lab justifiés dans `.trivyignore.yaml` |
| 10 | **Build du front et des services** (`npm run build`) | PR | Erreur de compilation TypeScript | IQ2 | **En place**, suivi de `npm run typecheck` (typage des tests, après le build des paquets partagés) |

Les étapes 3 à 10 s'exécutent dans des jobs parallèles quand elles sont indépendantes, avec la mise en cache des dépendances npm. Quand le monorepo comptera plus de composants, des filtres de chemins limiteront les jobs aux composants modifiés ([ADR-0001](../adr/0001-monorepo.md)).

### 3.2 Sur fusion dans `main`

| # | Étape | Déclencheur | Ce qui bloque | Indicateurs alimentés | État |
|---|---|---|---|---|---|
| 11 | **Rebuild des images** Docker depuis le commit de `main` (voir la remarque ci-dessous) | Fusion | Échec de build | IQ3 (surface de l'image) | **En place** (`cd.yml`, job `push-images`, S2-08) |
| 12 | **Trivy** sur les images rebuildées (mêmes options qu'à l'étape 9) | Après l'étape 11 | CRITICAL ou HIGH avec correctif disponible : **rien n'est poussé dans ECR** | IQ3 | **En place** (S2-08) |
| 13 | **Push dans ECR**, tag = SHA du commit de `main` | Après l'étape 12 | Échec d'authentification AWS (identifiants du lab expirés, message d'erreur explicite), échec de poussée | | **En place** (S2-08) : secrets de l'environment GitHub `production` (branche `main` seulement) ; étiquettes ECR immuables, une relance sur le même commit ne repousse pas |
| 14 | **Déploiement Helm sur EKS** (`helm upgrade --install --atomic --wait`, valeurs par environnement) | Après l'étape 13 | Pods non prêts dans le délai (sondes), retour arrière automatique | IQ4 (disponibilité) | **En place** (`cd.yml`, job `deploy`, `scripts/deploy-apps.sh`, S3-07) ; à valider sur le cluster à la prochaine session |
| 15 | **Smoke test** HTTPS par l'ALB : front, Keycloak, version (SHA) de chaque service, catalogue public, 401 sans jeton, redirection HTTP → HTTPS, certificat attendu | Après l'étape 14 | Code ou version inattendus, certificat différent de celui d'ACM | IQ4 | **En place** (`scripts/smoke-test.sh`, S3-07) ; à valider sur le cluster à la prochaine session |
| 16 | **OWASP ZAP baseline** sur l'URL déployée | Après l'étape 15 | Alerte de niveau élevé non justifiée | IQ3 (DAST) | **En place** (`cd.yml`, job `zap`, plan `tests/security/zap.yaml`, S4-02) ; premier passage sur EKS à la prochaine session |
| 17 | **k6** : scénario de charge versionné dans `tests/load/` | Manuel (`workflow_dispatch`) et démonstration | `thresholds` dépassés (p95 > 800 ms ou erreurs ≥ 1 %) | IQ4 | **En place** (`load-test.yml` et `scripts/load-test.sh`, S4-01) ; première mesure sur EKS à la prochaine session |

**Pourquoi rebuilder sur `main` ?** La fusion se fait en squash : le commit créé sur `main` a un SHA différent de ceux de la PR, et l'image construite en PR n'est pas poussée dans ECR (les PR n'ont pas accès aux identifiants AWS). Le pipeline reconstruit donc l'image depuis le commit de `main`, la **rescanne avec Trivy** et ne la pousse dans ECR qu'après un scan propre, avec le SHA de `main` comme tag. L'image déployée est ainsi celle qui a été scannée, et son tag renvoie exactement au code de `main`. Le contenu est équivalent à celui testé en PR (même arbre de fichiers), mais pas identique octet pour octet ; la promotion par digest, plus stricte, est écartée tant que les PR ne publient aucune image.

### 3.3 Hors pipeline : l'infrastructure

Terraform n'est pas lancé automatiquement. Le job `terraform` de la CI (depuis S2-01) vérifie seulement le code des deux racines, sans accès AWS : `terraform fmt -check`, `terraform validate` (init sans backend) et `tflint`. Il fait partie des vérifications requises de `main` depuis S2-08.

Dans le Learner Lab, l'infrastructure est créée au début de chaque session et détruite à la fin ([ADR-0004](../adr/0004-learner-lab.md)). `terraform plan` peut s'exécuter en PR (lecture seule) ; **`apply` et `destroy` restent des actions manuelles** décidées par l'utilisateur. Le job de déploiement vérifie d'abord que le cluster existe (`aws eks list-clusters`) et que la plateforme est installée, et se termine proprement avec un message explicite sinon, pour qu'une session sans infrastructure ne fasse pas échouer la fusion.

## 4. Accès du pipeline à AWS

| | Dans le POC (Learner Lab) | Cible production |
|---|---|---|
| Mécanisme | Identifiants temporaires du lab (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SESSION_TOKEN`) dans les secrets GitHub | **OIDC GitHub → IAM** : aucun secret AWS stocké |
| Durée de vie | Environ 4 h, à **renouveler à chaque session** | Quelques minutes, par exécution |
| Périmètre | Droits de LabRole, secrets liés à un *environment* GitHub réservé à `main` | Rôle IAM dédié, politique de confiance restreinte au dépôt et à la branche, moindre privilège |
| Conséquence | Les jobs 13 et 14 échouent si les secrets n'ont pas été mis à jour : première vérification à faire en cas d'échec | Aucune opération manuelle |

Cet écart est traité dans le [plan de remédiation](../remediation/README.md).

## 5. État actuel et reste à faire

**En place** (`.github/workflows/ci.yml`, `.github/workflows/cd.yml`, `.github/dependabot.yml`, `sonar-project.properties`, `.trivyignore.yaml`, `scripts/setup-branch-protection.sh`) :

- CI : `commitlint`, `secrets-scan` (gitleaks), `lint-test-build` (`npm ci`, lint, tests avec couverture, build, typage), `integration-tests` (acceptation), `sonarcloud` (quality gate bloquante), `images` (build + Trivy des 3 images), `trivy-config` (Terraform et manifestes), `terraform` (fmt, validate, tflint) ;
- `helm` (CI) : lint et rendu du chart pour chaque composant, validation des schémas Kubernetes (kubeconform), shellcheck des scripts ;
- CD : rebuild, rescan Trivy et push ECR des 3 images après une CI verte sur `main`, puis déploiement Helm et smoke test si le cluster de la session existe ;
- CodeQL en **configuration par défaut de GitHub** (langages `actions` et `javascript-typescript`, analyse hebdomadaire), sans fichier workflow dans le dépôt ;
- actions tierces de sécurité (Trivy, SonarQube) **épinglées par SHA de commit** : en mars 2026, la quasi-totalité des étiquettes de `aquasecurity/trivy-action` ont été réécrites vers un code malveillant (CVE-2026-33634). Les actions GitHub, AWS et HashiCorp restent référencées par version majeure, mises à jour par Dependabot ;
- permissions limitées à `contents: read` (plus `security-events: write` pour publier les rapports Trivy), annulation des exécutions redondantes (`concurrency`) ;
- Dependabot sur npm, GitHub Actions, Docker et Terraform ; versions majeures de TypeScript, ESLint, `@types/node` et de l'image Node ignorées jusqu'au rendu (décision du 14/12/2026).

**Vérifications requises de `main`** (`scripts/setup-branch-protection.sh`, à relancer par l'utilisateur) : `commitlint`, `secrets-scan`, `lint-test-build`, `integration-tests`, `sonarcloud`, `images (web-app)`, `images (catalog-service)`, `images (notification-service)`, `trivy-config`, `terraform`, `helm`, `CodeQL`.

**Mise en place de SonarCloud (une fois, par l'utilisateur)** : se connecter à sonarcloud.io avec GitHub, importer le dépôt (organisation `melandry27`, projet `Melandry27_collector-shop`), **désactiver l'analyse automatique** (Administration → Analysis Method), générer un jeton et l'enregistrer comme secret `SONAR_TOKEN` dans les secrets **Actions** et **Dependabot** du dépôt (sinon les PR Dependabot échouent au job `sonarcloud`).

**Reste à faire :**

| Sujet | Détail | Carte |
|---|---|---|
| Première exécution du job `deploy` | À valider sur le cluster pendant la prochaine session du lab | S3-07 |
| Alerte Dependabot `minimatch` (faible, dépendance de développement) | `@nestjs/cli` fixe `minimatch@11.0.9` ; forcer la version corrigée casse `nest build`. En attente d'une version corrigée de `@nestjs/cli` | Suivi |
| Mesure des indicateurs | Relevés de fin de sprint dans [indicateurs-qualite.md](indicateurs-qualite.md) | Chaque sprint |

## 6. Pourquoi ce découpage

- **Retour rapide d'abord** : les contrôles peu coûteux (messages, secrets, lint, tests unitaires) précèdent les contrôles lourds (intégration, images, scan), pour échouer tôt.
- **Une image scannée avant d'être poussée** : en PR, l'image est construite et scannée pour bloquer la fusion ; sur `main`, elle est reconstruite (le squash change le SHA), rescannée, et seule une image sans vulnérabilité corrigeable arrive dans ECR, avec le SHA de `main` pour tag.
- **Sécurité décalée vers la gauche** : SAST, SCA, secrets et scan d'images bloquent avant la fusion ; le DAST ne peut s'exécuter qu'après déploiement, il est donc le dernier filet.
- **Déploiement réversible** : `--atomic` et les sondes évitent de laisser un déploiement à moitié appliqué.
