# Storyboard

Brouillon du 15/12/2026 : trame et visuels de chaque chapitre. Le texte exact de la voix off sera écrit en S4-07, quand toutes les preuves seront filmées. Durée totale visée : **18 min 30** (maximum 20 min).

Légende des visuels : **[P]** preuve filmée, **[S]** schéma tiré du dépôt, **[H]** habillage généré (Gemini).

## Vue d'ensemble

| # | Chapitre | Critères | Durée | Début |
|---|---|---|---|---|
| 0 | Introduction | — | 0:45 | 0:00 |
| 1 | Processus qualité | C6, C7, C9 | 3:00 | 0:45 |
| 2 | Architecture et décisions | C2 | 2:00 | 3:45 |
| 3 | Expérimentation en bac à sable | C1 | 3:00 | 5:45 |
| 4 | Pipeline CI/CD | C4 | 3:00 | 8:45 |
| 5 | Démonstration sur EKS | C3, C5 | 4:00 | 11:45 |
| 6 | Sécurité et remédiation | C8 | 2:00 | 15:45 |
| 7 | Bilan | — | 0:45 | 17:45 |
| | **Total** | | **18:30** | |

---

## 0. Introduction (0:45)

**Message clé** : je suis Lead Developer de Collector.shop et je montre comment j'ai livré un POC sécurisé et industrialisé dans un environnement contraint.

**Trame de la voix off**
- Collector.shop : place de marché d'objets de collection entre particuliers, commission de 5 %.
- Mon rôle : Lead Developer, chargé du processus qualité, du POC et de la remédiation.
- La contrainte : AWS Academy Learner Lab (pas de rôle IAM, sessions de 4 heures, budget limité).
- Le plan de la vidéo : les 7 chapitres, dans l'ordre de la grille.

**Visuels** : [H] clip d'ouverture (logo, vitrine d'objets de collection) → [H] carton titre → [S] sommaire animé (8 chapitres).

## 1. Processus qualité (3:00) — C6, C7, C9

**Message clé** : la qualité est pilotée par 4 indicateurs mesurés automatiquement, une politique de tests et un plan de montée en compétences.

**Trame de la voix off**
- Les 4 indicateurs ISO 25010 et leur lien avec la dette technique (IQ1 couverture, IQ2 maintenabilité, IQ3 vulnérabilités, IQ4 performance sous charge).
- Les relevés réels : SonarCloud (couverture, duplication, quality gate), Trivy, k6.
- La politique de tests : pyramide, outils, qui fait quoi ; 2 types appliqués et qui passent.
- La cartographie des compétences et l'action de formation retenue.
- La maîtrise de la dette : les versions majeures écartées volontairement avant le rendu.

**Visuels** : [S] tableau des 4 indicateurs → [P] tableau de bord SonarCloud → [S] pyramide des tests → [P] job `lint-test-build` avec couverture → [S] matrice des compétences.

**Sources** : `docs/process/indicateurs-qualite.md`, `politique-de-tests.md`, `competences.md`.

## 2. Architecture et décisions (2:00) — C2

**Message clé** : un découpage en deux services et un front, des échanges par événements, et chaque choix est justifié par un ADR.

**Trame de la voix off**
- Architecture cible, puis périmètre du POC sur le Learner Lab.
- Découpage : catalog-service (catalogue et contrôle automatique), notification-service, web-app ; événement `article.publie` sur RabbitMQ.
- Sécurité : Keycloak (OIDC PKCE, rôles), HTTPS, secrets dans Secrets Manager, images non root.
- Les décisions clés : Azure → AWS, Learner Lab, ALB plutôt qu'Ingress NGINX (en fin de vie), photos dans S3 par URL pré-signée.

**Visuels** : [S] schéma d'architecture animé (cible puis POC) → [S] frise des 5 ADR → [P] code Terraform (rapide).

**Sources** : `docs/architecture/README.md`, `docs/adr/`.

## 3. Expérimentation en bac à sable (3:00) — C1

**Message clé** : chaque brique a été testée dans le lab avec un protocole reproductible, et les résultats justifient son adoption ou son rejet.

**Trame de la voix off**
- Objectifs, hypothèses et environnement exact (versions, région, types d'instances).
- ALB + HTTPS sans domaine : certificat auto-signé importé dans ACM ; PKCE fonctionne-t-il ?
- Keycloak : jeton obtenu puis vérifié avec la JWKS ; comparaison avec Cognito.
- RabbitMQ : 1 000 messages, consommateur arrêté puis relancé, pod supprimé ; messages perdus : 0 (à mesurer).
- Prometheus et Grafana ; durée de création du cluster.
- Décision par technologie et limites.

**Visuels** : [P] `terraform apply` accéléré → [P] page HTTPS avec l'avertissement de certificat → [P] console Keycloak et vérification du jeton → [P] interface RabbitMQ pendant le test → [S] tableau « technologie / résultat / décision ».

**Sources** : `docs/experimentation/README.md` (S2-06).

## 4. Pipeline CI/CD (3:00) — C4

**Message clé** : du commit à ECR, chaque étape est automatisée et bloquante, et le pipeline a réellement arrêté des images vulnérables.

**Trame de la voix off**
- Le schéma : PR → contrôles bloquants → fusion → rebuild, rescan, push ECR → déploiement Helm.
- Démonstration : une PR et ses 10 vérifications requises.
- L'histoire vraie : Trivy refuse les images (49 CVE HIGH ou CRITICAL), correction (npm retiré des images d'exécution), relance verte.
- La sécurité de la chaîne elle-même : actions tierces épinglées par SHA après la compromission de trivy-action.
- Le CD : rebuild depuis `main`, tag = SHA, étiquettes ECR immuables, identifiants du lab dans un environment GitHub protégé.

**Visuels** : [S] schéma CI/CD animé → [P] PR #37 et ses vérifications → [P] journal Trivy en échec puis job vert → [P] exécution `cd.yml` et images dans ECR → [P] déploiement Helm (S3-07).

**Sources** : `docs/process/ci-cd.md`, `.github/workflows/`.

## 5. Démonstration sur EKS (4:00) — C3, C5

**Message clé** : la fonctionnalité métier répond au besoin, sur un environnement managé qui tient la charge.

**Trame de la voix off**
- Le parcours : un vendeur se connecte, publie un article avec des photos.
- Le contrôle automatique : accepté, refusé (prix à 0 €) avec un motif, revue manuelle (prix supérieur à 10 fois la médiane).
- La notification reçue par un acheteur dont un centre d'intérêt correspond.
- L'environnement : EKS, 2 nœuds, réplicas, probes, RDS, secrets.
- La montée en charge : k6, HPA qui ajoute des pods, latence p95 et taux d'erreur dans Grafana.

**Visuels** : [P] parcours dans l'application (écran partagé vendeur / acheteur) → [P] `kubectl get pods,hpa` → [P] k6 en direct et Grafana → [S] résultats IQ4.

**Sources** : `docs/backlog/user-stories.md`, `tests/load/`.

## 6. Sécurité et remédiation (2:00) — C8

**Message clé** : les risques critiques sont identifiés à partir des tests et des métriques, et un plan priorisé mène du POC à la cible.

**Trame de la voix off**
- Au moins 2 bonnes pratiques appliquées dans le POC (HTTPS, OIDC, scans bloquants, images non root, secrets hors du dépôt).
- Résultats des analyses : Trivy, CodeQL, Dependabot, ZAP.
- Écarts imposés par le lab et assumés (LabRole partagé, API EKS publique, pas de NAT, pas de KMS).
- Plan de remédiation priorisé : risque, action, effort, échéance.

**Visuels** : [S] tableau POC → cible → [P] rapport ZAP → [S] plan de remédiation (matrice risque × effort).

**Sources** : `docs/process/devsecops.md`, `docs/remediation/README.md` (S4-04), `.trivyignore.yaml`.

## 7. Bilan (0:45)

**Message clé** : objectifs atteints, limites assumées, prochaines étapes.

**Trame de la voix off** : récapitulatif par critère (10 coches), ce que je referais autrement, les 3 prochaines actions.

**Visuels** : [S] récapitulatif animé des 10 critères → [H] clip de clôture (logo).
