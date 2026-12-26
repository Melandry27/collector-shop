# Politique de tests

Carte S1-06. Critère visé : **C7** (processus formalisé : types, outils, parties prenantes ; au moins 2 types appliqués au POC et qui passent).

La politique s'appuie sur le [pipeline CI/CD](ci-cd.md) pour l'exécution, sur les [indicateurs qualité](indicateurs-qualite.md) pour les seuils, et sur les [user stories](../backlog/user-stories.md) pour les critères d'acceptation.

## 1. Principes

1. **Pyramide des tests** : beaucoup de tests unitaires rapides, moins de tests d'intégration, peu de tests de bout en bout.
2. **Un critère d'acceptation = au moins un test automatisé.** Chaque scénario Gherkin de la backlog est traçable jusqu'à un test.
3. **Les tests tournent dans la CI**, pas seulement en local ; une fusion n'est possible que si ils passent.
4. **Tests isolés et reproductibles** : PostgreSQL et RabbitMQ sont lancés à la demande par Testcontainers, sans dépendance à un environnement partagé.
5. **Cas d'erreur d'abord pour la sécurité** : chaque règle d'autorisation est testée dans les deux sens (accès autorisé, accès refusé en 401 ou 403).

```mermaid
flowchart TB
  e2e[Bout en bout<br/>Playwright, bonus<br/>peu de tests, lents]
  acc[Acceptation et intégration<br/>Supertest + Testcontainers<br/>API, base, messagerie]
  unit[Unitaires<br/>Vitest<br/>nombreux, très rapides]
  e2e --- acc --- unit
  sec[Sécurité : secrets, SAST, SCA, images, DAST]
  perf[Charge : k6]
  sec -. transverse .- unit
  perf -. sur environnement déployé .- e2e
```

## 2. Types de tests

| Type | Objectif | Outil | Périmètre | Seuil | Moment dans le pipeline | Responsable |
|---|---|---|---|---|---|---|
| **Unitaire** | Vérifier une règle isolée, sans réseau ni base | Vitest | Règles du contrôle automatique (photo, e-mail ou téléphone dans la description, prix anormal), appariement des centres d'intérêt, mapping des événements | Couverture du code de domaine ≥ 85 % (cible), ≥ 80 % sur le nouveau code (bloquant), voir IQ1 | PR, étape « Tests unitaires » | Développeur auteur du code ; relecture par le lead dev |
| **Intégration** | Vérifier les interactions réelles entre un service et ses dépendances | Vitest, Supertest, Testcontainers (PostgreSQL, RabbitMQ, S3 simulé par RustFS) | Persistance de `catalog-service` (articles, motifs de refus), publication de `article.publie` sur l'exchange `collector.events`, consommation et idempotence dans `notification-service` | 100 % des tests passent ; aucun test ignoré sans justification | PR, étape « Tests d'intégration » | Développeur ; lead dev pour le contrat d'événements |
| **Acceptation** | Prouver qu'une user story répond au besoin, scénario par scénario | Vitest + Supertest sur l'API, écrits à partir des scénarios Gherkin | Les 9 stories du POC vérifiables par l'API : connexion vendeur, publication, acceptation, refus avec motif, revue manuelle, catalogue public, centres d'intérêt, notification, 401 / 403 | Chaque scénario Gherkin de priorité *Must* est couvert et passe | PR, avec les tests d'intégration | Lead dev (rédaction avec le PO), développeur (implémentation) |
| **Non-régression** | S'assurer qu'une modification ne casse pas l'existant | Toute la suite unitaire + intégration + acceptation rejouée ; test de contrat sur `packages/contracts` (compilation TypeScript du producteur et du consommateur contre les mêmes types) | Tout le monorepo | 0 échec ; tout bug corrigé est accompagné d'un test qui le reproduit | Chaque PR et chaque fusion sur `main` | Développeur auteur de la correction |
| **Charge** | Mesurer le temps de réponse et le taux d'erreur, démontrer la montée en charge | k6 | Parcours « consulter le catalogue » (lecture) et « publier un article » (écriture) sur EKS | p95 ≤ 300 ms et erreurs < 0,1 % (cible) ; p95 > 800 ms ou erreurs ≥ 1 % (bloquant), voir IQ4 | Après déploiement, manuel en CI et en démonstration | Lead dev ; SRE à terme |
| **Sécurité : secrets** | Empêcher la fuite de secrets | gitleaks | Historique complet du dépôt | 0 secret détecté | PR et `main` | Chaque contributeur ; lead dev pour les exceptions |
| **Sécurité : SAST** | Détecter les failles dans le code écrit | SonarCloud, CodeQL | Code TypeScript des services et du front | 0 alerte haute ou critique non justifiée ; points sensibles revus à 100 % | PR et hebdomadaire | Développeur ; lead dev arbitre |
| **Sécurité : SCA et images** | Détecter les dépendances et images vulnérables | Dependabot, `npm audit`, Trivy | Dépendances npm, images Docker, configuration Terraform et Helm | 0 CRITICAL / HIGH corrigeable (IQ3) | PR, `main`, hebdomadaire | Développeur ; lead dev pour les exceptions datées |
| **Sécurité : DAST** | Détecter les failles de l'application déployée | OWASP ZAP (baseline) | URL publique de l'environnement EKS | 0 alerte de niveau élevé non justifiée | Après chaque déploiement sur `main` | Lead dev ; QA / SRE à terme |
| **Bout en bout** *(bonus)* | Valider un parcours complet depuis le navigateur | Playwright | Connexion vendeur, publication, notification reçue côté acheteur ; vérifications d'accessibilité automatisables (axe) | Parcours nominal vert ; non bloquant tant qu'il n'est pas stabilisé | Après déploiement, manuel au départ | QA automaticien (recrutement), lead dev en attendant |

**Outil de test (décision du 20/11/2026, S2-07)** : Vitest remplace Jest. NestJS 12, version courante, est distribué en modules ES (ESM), que Jest ne charge pas sans configuration expérimentale ; Vitest charge l'ESM nativement et c'est déjà l'outil du front (Vite) : un seul outil de test pour tout le monorepo. Les services NestJS compilent leurs tests avec SWC (`unplugin-swc`), qui conserve les métadonnées de décorateurs nécessaires à l'injection de dépendances. L'écriture des tests (`describe`, `it`, `expect`) et Supertest sont inchangés.

## 3. Traçabilité entre stories et tests

Convention : le nom du fichier de test reprend l'identifiant de la story, et chaque test reprend le titre du scénario Gherkin. Ainsi `tests/acceptance/src/us-04-controle-refuse.acceptance.spec.ts` couvre la story US-04. Les scénarios vérifiés ailleurs (Keycloak, composants React) sont listés dans la [traçabilité du backlog](../backlog/user-stories.md).

Les tests d'acceptation démarrent **les deux services compilés, dans deux processus**, reliés seulement par RabbitMQ, sur de vraies dépendances (PostgreSQL 17, RabbitMQ 4, stockage S3). Les photos sont réellement envoyées par URL pré-signée. Seul Keycloak est remplacé, par un émetteur de test qui publie sa JWKS en HTTP.

| Story ([user-stories.md](../backlog/user-stories.md)) | Test d'acceptation | Tests unitaires associés |
|---|---|---|
| US-01 Connexion vendeur | Appel de l'API avec un jeton Keycloak valide / absent / expiré | Gardes d'authentification et de rôle |
| US-02 Publier un article | Demande d'URL d'envoi (type, taille, nombre de photos), création d'un article, validation des champs obligatoires ; S3 simulé par RustFS | Validation des DTO, règles d'envoi des photos |
| US-03 Contrôle accepte | Article valide → statut publié + événement `article.publie` | Règles d'acceptation |
| US-04 Contrôle refuse | Un cas par motif de refus (photo absente ou non envoyée, coordonnées, prix) + événement `article.refuse` | Détection e-mail et téléphone, bornes de prix (0 €, 0,01 €, 10 000 €, 10 000,01 €) |
| US-04b Revue manuelle | Prix > 10 × médiane de la catégorie → statut `MANUAL_REVIEW`, aucun événement | Calcul de la médiane, seuil de 5 articles publiés, priorité des motifs de refus |
| US-05 Catalogue sans compte | Lecture sans jeton, seuls les articles publiés sont visibles | Filtres de liste |
| US-06 Centres d'intérêt | Enregistrement et relecture des centres d'intérêt de l'acheteur | Validation des catégories |
| US-07 Notification | Événement publié → notification créée pour les acheteurs correspondants uniquement, sans doublon à la relivraison | Appariement, idempotence par `eventId` |
| US-08 401 / 403 | Matrice rôle × endpoint | Gardes de rôle |

## 4. Parties prenantes

| Partie prenante | Statut dans le POC | Rôle dans la politique de tests |
|---|---|---|
| **Développeurs** (2 confirmés) | Équipe cible ; le POC est réalisé par le lead dev seul | Écrivent les tests unitaires, d'intégration et d'acceptation de leur code ; corrigent les échecs ; ajoutent un test de non-régression à chaque bug |
| **Lead dev** | Rôle tenu par l'étudiant | Définit la politique, relit les tests et les contrats d'événements, arbitre les exceptions de sécurité, maintient les seuils, lance les tests de charge |
| **QA automaticien** | Recrutement envisagé, **absent du POC** : le lead dev tient le rôle | Industrialise les tests de bout en bout (Playwright), maintient les jeux de données, challenge les critères d'acceptation avec le PO, suit la stabilité (tests instables) |
| **DevOps / SRE** | Recrutement envisagé, **absent du POC** | Maintient l'environnement de test (EKS, pipeline), fiabilise les tests de charge et d'observabilité |
| **PO ou direction** | Rôle joué par le cahier des charges et l'utilisateur | Valide les scénarios Gherkin avant développement et prononce la recette en fin de sprint à partir des rapports d'acceptation |

Répartition des responsabilités (R : réalise, A : approuve, C : consulté, I : informé) :

| Activité | Développeur | Lead dev | QA | SRE | PO / direction |
|---|---|---|---|---|---|
| Rédiger les scénarios Gherkin | C | R | C | | A |
| Écrire les tests unitaires et d'intégration | R | A | C | | |
| Écrire les tests d'acceptation | R | A | C | | I |
| Maintenir la suite de bout en bout | C | A | R | | |
| Définir et exécuter les tests de charge | C | A | C | R | I |
| Traiter les alertes de sécurité | R | A | | C | I |
| Prononcer la recette | I | R | C | | A |

## 5. Environnements et données de test

| Niveau de test | Environnement | Données |
|---|---|---|
| Unitaire | Poste de développement et runner CI, sans service externe | Valeurs construites dans le test |
| Intégration et acceptation | Runner CI avec Docker : conteneurs PostgreSQL et RabbitMQ créés puis détruits par Testcontainers ; Keycloak remplacé par des jetons signés avec une clé de test, ou conteneur Keycloak pour les scénarios de rôles | Fabriques de données dans le code, base vierge à chaque suite |
| Smoke, DAST, charge | Environnement EKS du Learner Lab, créé à la session | Données de démonstration injectées par script, jamais de données réelles |

## 6. Règles de gestion

- **Tests instables** : un test qui échoue de façon intermittente est mis en quarantaine avec une carte `dette-technique` dans la semaine ; il ne reste pas désactivé sans suivi.
- **Aucun `skip` sans carte associée** dans le code fusionné.
- **Bug corrigé = test ajouté** qui échoue avant la correction et passe après.
- **Revue** : un changement de règle du contrôle automatique n'est fusionné qu'avec le scénario Gherkin correspondant mis à jour.

## 7. Sorties attendues

| Sortie | Format | Produite par | Conservée où | Destinataire |
|---|---|---|---|---|
| Rapport de tests unitaires et d'intégration | JUnit XML, console | Vitest | Artefact de la CI | Développeurs |
| Couverture | `lcov` et rapport HTML | Vitest (`@vitest/coverage-v8`) | Artefact de la CI, SonarCloud | Lead dev (IQ1) |
| Quality gate et dette technique | Tableau de bord SonarCloud | SonarCloud | SonarCloud | Lead dev (IQ1, IQ2) |
| Rapport de vulnérabilités | SARIF | Trivy, CodeQL | Onglet Security de GitHub | Lead dev (IQ3) |
| Rapport DAST | HTML et JSON | OWASP ZAP | Artefact de la CI | Lead dev, base du plan de remédiation |
| Résultats de charge | Résumé JSON k6, captures Grafana | k6, Grafana | Artefact de la CI, dossier de démonstration | Lead dev, jury (IQ4) |
| Rapport de recette | Tableau scénario → résultat → date | Lead dev à partir de l'exécution des tests d'acceptation | `docs/` à chaque fin de sprint | PO / direction |

## 8. Preuves pour le POC (critère C7)

État au 26/12/2026 :

| Type | Nombre | Où |
|---|---|---|
| Unitaires et intégration | 202 : catalog-service 117, nest-common 48, notification-service 35, contracts 2 | `lint-test-build` |
| Composants et logique du front | 136 (152 avec l'écran de correction d'un article) | `lint-test-build` |
| Acceptation (scénarios Gherkin) | 52 | `integration-tests`, rapport de recette dans le résumé du job |
| Sécurité | gitleaks, CodeQL, SonarCloud, Trivy | Chaque PR |
| Dynamique (ZAP) et charge (k6) | Plans et scripts versionnés, essayés sur la pile locale | À exécuter sur EKS à la prochaine session |
