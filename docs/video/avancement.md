# Avancement par critère

État au **15/12/2026**. À mettre à jour à chaque fin de session AWS ou de carte Trello.

## Est-on à mi-parcours ?

Pas tout à fait : environ **un tiers** du travail est fait (11 cartes terminées sur 38, 2 presque terminées). Le cadrage (sprint 1) et l'industrialisation (CI/CD, Terraform) sont solides ; le déploiement sur AWS, la fonctionnalité métier et les mesures sous charge, qui pèsent sur C1, C3 et C5, restent à faire.

## Carte des critères

Vert : fait et prouvé. Orange : commencé. Rouge : pas commencé.

```mermaid
flowchart LR
  classDef done fill:#1f7a4d,stroke:#0f3d26,color:#ffffff
  classDef partial fill:#c27c0e,stroke:#5e3c06,color:#ffffff
  classDef todo fill:#a8322d,stroke:#541916,color:#ffffff

  subgraph Q["Processus qualité"]
    C9["C9 Compétences<br/>~70 %"]:::done
    C6["C6 Indicateurs qualité<br/>~40 %"]:::partial
    C7["C7 Processus de test<br/>~40 %"]:::partial
    C4["C4 CI/CD<br/>~80 %"]:::done
  end

  subgraph P["POC"]
    C2["C2 Qualité technique<br/>~35 %"]:::partial
    C1["C1 Expérimentation<br/>~10 %"]:::todo
    C3["C3 Fonctionnalité métier<br/>0 %"]:::todo
    C5["C5 Environnement managé<br/>0 %"]:::todo
  end

  subgraph R["Remédiation et rendu"]
    C8["C8 Remédiation sécurité<br/>~25 %"]:::partial
    C10["C10 Vidéo<br/>~5 %"]:::todo
  end

  SA(["Session A<br/>infra + HTTPS"]) --> C5
  SA --> C1
  SB(["Session B<br/>Keycloak + RabbitMQ"]) --> C1
  SC(["Session C<br/>monitoring + Helm"]) --> C5
  DEV(["Code métier<br/>S3-01 à S3-06"]) --> C3
  SD(["Session D<br/>démo + k6 + ZAP"]) --> C3
  SD --> C6
  SD --> C8
  C4 --> C5
```

## Inventaire : ce qui est fait et sa preuve

| Critère | Fait | Preuve dans le dépôt | Reste à faire |
|---|---|---|---|
| **C1** Expérimentation | Learner Lab préparé (S1-01), contraintes analysées | [ADR-0004](../adr/0004-learner-lab.md), [protocole (plan)](../experimentation/README.md) | Sessions A, B, C : ALB/HTTPS, Keycloak, RabbitMQ, Prometheus ; résultats chiffrés et décisions (S2-02 à S2-06) |
| **C2** Qualité technique | Architecture cible et POC, 5 ADR, monorepo, 3 services conteneurisés (images non root), Terraform en deux racines | [architecture](../architecture/README.md), [ADR](../adr/), PR #12 (squelettes), PR #29, #35, #36 (Terraform) | Communication par RabbitMQ, authentification Keycloak, orchestration sur EKS |
| **C3** Fonctionnalité métier | Exigences reformulées, user stories avec critères d'acceptation Gherkin, règles de gestion (prix, photos) | [user-stories.md](../backlog/user-stories.md) | Code : S3-01 à S3-05 |
| **C4** CI/CD | Schéma détaillé, pipeline réel : commitlint, gitleaks, lint, tests et couverture, SonarCloud, build et Trivy des images, trivy config, Terraform ; CD vers ECR ; Dependabot, CodeQL | [ci-cd.md](../process/ci-cd.md), [ci.yml](../../.github/workflows/ci.yml), [cd.yml](../../.github/workflows/cd.yml), PR #37 | Premier CD vert (session A), déploiement Helm sur EKS (S3-07) |
| **C5** Environnement managé | Infrastructure codée (EKS, RDS, ECR, Secrets Manager) | [infra/terraform](../../infra/terraform/README.md) | Premier `apply`, déploiement, réplicas, HPA, démonstration de charge (S3-08, S4-01) |
| **C6** Indicateurs qualité | 4 indicateurs ISO 25010 reliés à la dette technique ; premier relevé SonarCloud le 15/12 : couverture 77,1 %, duplication 4,8 %, 0 problème, quality gate passée | [indicateurs-qualite.md](../process/indicateurs-qualite.md), tableau de bord SonarCloud | Relevés à chaque sprint, IQ4 sous charge, analyse de la dette (S4-03) |
| **C7** Processus de test | Politique de tests (types, outils, parties prenantes) ; 27 tests unitaires Vitest en CI avec couverture | [politique-de-tests.md](../process/politique-de-tests.md), job `lint-test-build` | Tests d'intégration Testcontainers (S3-06), k6 (S4-01) |
| **C8** Remédiation | Cycle DevSecOps et STRIDE, écarts POC/cible documentés ; mesures réelles : secrets bloqués (gitleaks), 49 CVE trouvées par Trivy puis corrigées, actions de sécurité épinglées par SHA après la compromission de trivy-action, 5 écarts du lab justifiés, plans Terraform exclus de Git | [devsecops.md](../process/devsecops.md), [.trivyignore.yaml](../../.trivyignore.yaml), PR #35, #37 | ZAP (S4-02), plan de remédiation priorisé (S4-04) |
| **C9** Compétences | Matrice compétences × profils, expertises à acquérir, formation détaillée | [competences.md](../process/competences.md) | Relecture finale |
| **C10** Présentation | Format, but, storyboard, guide de style | Ce dossier | Capture des plans, schémas animés, script, voix off, montage |

## Anecdotes à raconter dans la vidéo

Ce qui rend une présentation technique crédible, ce sont les problèmes rencontrés et la façon de les traiter.

| Date | Fait | Critère | Chapitre |
|---|---|---|---|
| 08/10 | Azure abandonné faute d'abonnement, passage à AWS (ADR-0002) | C2 | 2 |
| 27/10 | Learner Lab : pas de rôle IAM, pas d'OIDC, sessions de 4 h → Terraform en deux racines, destruction à chaque session | C1, C2 | 3 |
| 20/11 | Pas de nom de domaine → certificat auto-signé importé dans ACM, car PKCE exige un contexte sécurisé | C1, C8 | 3 |
| 14/12 | Trivy bloque les images : 22 CVE HIGH dans le `tar` embarqué par npm, 27 dans l'image nginx → npm retiré des images, paquets mis à jour | C4, C8 | 4 |
| 14/12 | Compromission de `trivy-action` en mars 2026 → actions de sécurité épinglées par SHA de commit | C4, C8 | 4, 6 |
| 14/12 | Fichiers de plan Terraform contenant des secrets non ignorés → corrigé en relecture | C8 | 6 |
| 14/12 | Versions majeures (TypeScript 7, ESLint 10, Node 26) volontairement écartées avant le rendu : maîtrise de la dette | C6 | 1 |
| 15/12 | Première quality gate SonarCloud passée | C6 | 1, 4 |

## Planning jusqu'au rendu

Proposition du 14/12, à valider ; les sessions AWS dépendent de la disponibilité du lab.

```mermaid
gantt
  title Fin du projet (proposition)
  dateFormat YYYY-MM-DD
  axisFormat %d/%m

  section Sans AWS (code et documents)
  CI/CD et Terraform (S2-01, S2-08)       :done,    a1, 2026-12-14, 2d
  Dossier vidéo (S4-06, préparation)      :active,  a2, 2026-12-15, 1d
  API publication et contrôle (S3-02, S3-03) :      a3, 2026-12-16, 3d
  Auth, notifications, écrans (S3-01, S3-04, S3-05) : a4, after a3, 4d
  Tests d'intégration (S3-06)             :         a5, after a4, 2d
  Protocole d'expérimentation (S2-06)     :         a6, 2026-12-24, 2d
  Indicateurs, remédiation, documentation (S4-03 à S4-05) : a7, 2026-12-28, 2d

  section Sessions AWS (filmées)
  Session A infra, HTTPS, ECR             :crit,    s1, 2026-12-17, 1d
  Session B Keycloak, RabbitMQ            :crit,    s2, 2026-12-18, 1d
  Session C monitoring, Helm, HPA         :crit,    s3, 2026-12-22, 1d
  Session D démo, k6, ZAP                 :crit,    s4, 2026-12-26, 1d

  section Vidéo
  Schémas animés et habillage (S4-06)     :         v1, 2026-12-28, 3d
  Script et assemblage (S4-07)            :         v2, 2026-12-30, 2d
  Voix off, montage, export (S4-08)       :crit,    v3, 2027-01-01, 3d
```
