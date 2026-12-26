# Indicateurs qualité (ISO/IEC 25010) et dette technique

Carte S1-03. Critère visé : **C6** (au moins 4 indicateurs mesurés, axes d'amélioration sur la dette technique).

## 1. Principe

Quatre indicateurs, chacun rattaché à une caractéristique de la norme ISO/IEC 25010, mesuré automatiquement dans le pipeline (voir [ci-cd.md](ci-cd.md)) et assorti de deux seuils :

- **seuil cible** : la valeur qu'on vise, en dessous de laquelle on ouvre une action d'amélioration ;
- **seuil bloquant** : la valeur qui fait échouer le pipeline (ou, pour les indicateurs mesurés après déploiement, interdit de passer à l'étape suivante).

Un indicateur qui ne bloque rien et que personne ne relit n'évite pas la dette : c'est pourquoi chaque fiche précise l'action déclenchée par un dépassement.

| Réf. | Indicateur | Caractéristique ISO 25010 (sous-caractéristique) | Outil | Étape du pipeline |
|---|---|---|---|---|
| IQ1 | Couverture de tests de la logique métier | Maintenabilité (testabilité) | Vitest, SonarCloud | PR |
| IQ2 | Dette technique et note de maintenabilité | Maintenabilité (modularité, analysabilité, modifiabilité) | SonarCloud | PR |
| IQ3 | Vulnérabilités critiques et hautes ouvertes | Sécurité (confidentialité, intégrité, responsabilité) | Trivy, Dependabot, CodeQL, OWASP ZAP | PR, `main`, hebdomadaire |
| IQ4 | Temps de réponse p95 et taux d'erreur sous charge | Efficacité de performance (comportement temporel, capacité) ; Fiabilité (disponibilité) | k6, Prometheus, Grafana | Après déploiement |

```mermaid
flowchart LR
  subgraph PR[Pull request]
    vitest[Vitest + couverture] --> sonar[SonarCloud]
    trivyfs[Trivy dépendances et images] --> gate
    codeql[CodeQL] --> gate
    sonar --> gate{Contrôles bloquants<br/>IQ1, IQ2, IQ3}
  end
  subgraph Main[Après fusion sur main]
    deploy[Déploiement EKS] --> zap[OWASP ZAP baseline]
    deploy --> k6[k6]
  end
  gate -->|OK| Main
  zap --> iq3[(IQ3)]
  trivyfs --> iq3
  codeql --> iq3
  k6 --> iq4[(IQ4)]
  k6 -. métriques /metrics .-> graf[Grafana]
  iq3 --> backlog[Backlog de dette technique]
  iq4 --> backlog
  gate -->|KO| fix[Correction avant fusion]
```

## 2. Fiches

### IQ1 : couverture de tests de la logique métier

| Rubrique | Contenu |
|---|---|
| Caractéristique visée | Maintenabilité, sous-caractéristique **testabilité** (un code couvert se modifie sans crainte de régression). |
| Définition mesurable | Pourcentage de lignes **et** de branches exécutées par les tests unitaires, sur le code de domaine : règles du contrôle automatique d'un article (photo, coordonnées dans la description, prix anormal) et appariement centres d'intérêt / article dans `notification-service`. Sont exclus de l'assiette les modules NestJS, DTO, fichiers de configuration et code généré. |
| Outil et emplacement | Vitest (`--coverage`, rapport `lcov`) dans le job de tests de la PR ; import dans SonarCloud pour la quality gate. |
| Seuil cible | ≥ 85 % de couverture sur le code de domaine. |
| Seuil bloquant | < 80 % de couverture sur le **nouveau code** (condition de la quality gate SonarCloud) ; la PR n'est pas fusionnable. |
| Action en cas de dépassement | Sous la cible : une carte « tests manquants » est ajoutée au sprint en cours. Sous le seuil bloquant : écrire les tests avant la fusion, y compris les cas d'erreur des critères d'acceptation Gherkin ([user-stories.md](../backlog/user-stories.md)). |
| Limite connue | Une couverture élevée ne prouve pas la qualité des assertions. Elle est complétée par les tests d'acceptation (voir [politique-de-tests.md](politique-de-tests.md)) et par la revue de PR. |

### IQ2 : dette technique et note de maintenabilité

| Rubrique | Contenu |
|---|---|
| Caractéristique visée | Maintenabilité : **modularité**, **analysabilité**, **modifiabilité**. |
| Définition mesurable | Ratio de dette technique SonarCloud (temps estimé de correction des « code smells » rapporté au temps estimé de développement) et **note de maintenabilité** (A à E) ; complexité cognitive par fonction et taux de duplication du nouveau code en indicateurs de contexte. |
| Outil et emplacement | SonarCloud, quality gate évaluée sur chaque PR (analyse de `lint-test-build`, ajoutée en S2-08). |
| Seuil cible | Note **A** (ratio de dette ≤ 5 %) sur l'ensemble du code ; complexité cognitive ≤ 15 par fonction ; duplication ≤ 3 % du nouveau code. |
| Seuil bloquant | Note de maintenabilité inférieure à **A** sur le nouveau code, ou duplication > 3 % du nouveau code (conditions de la quality gate « Sonar way »). |
| Action en cas de dépassement | Refactorer avant fusion. Si la dette existante (hors nouveau code) passe sous la note A, ouvrir une carte de remboursement et y consacrer au minimum 10 % de la capacité du sprint suivant. |
| Limite connue | Les estimations de SonarCloud sont des ordres de grandeur ; l'indicateur sert à détecter une tendance, pas à chiffrer un coût exact. |

### IQ3 : vulnérabilités critiques et hautes ouvertes

| Rubrique | Contenu |
|---|---|
| Caractéristique visée | Sécurité : confidentialité, intégrité, responsabilité (traçabilité). |
| Définition mesurable | Nombre de vulnérabilités de sévérité **CRITICAL** ou **HIGH**, ouvertes, dont un correctif existe, dans trois périmètres : dépendances npm et images de conteneurs (Trivy, Dependabot), code source (CodeQL, SonarCloud) et application déployée (OWASP ZAP). |
| Outil et emplacement | Trivy sur les images à chaque PR (`--severity CRITICAL,HIGH --ignore-unfixed --exit-code 1`) ; CodeQL sur PR et une fois par semaine ; Dependabot hebdomadaire ; ZAP baseline après chaque déploiement sur `main`. Les résultats sont publiés au format SARIF dans l'onglet Security de GitHub. |
| Seuil cible | **0** vulnérabilité critique ou haute ouverte. |
| Seuil bloquant | **≥ 1** CRITICAL ou HIGH avec correctif disponible : la PR est bloquée (Trivy ; CodeQL le sera une fois ajouté aux vérifications requises de `main`, voir [ci-cd.md](ci-cd.md)) ou le déploiement suivant est refusé (alerte ZAP de niveau élevé). |
| Action en cas de dépassement | Mettre à jour la dépendance ou l'image de base. Si aucun correctif n'existe, consigner une exception datée dans `.trivyignore` avec la justification, la mesure compensatoire et une date de réexamen ≤ 30 jours ; l'exception est reportée dans [le plan de remédiation](../remediation/README.md). |
| Limite connue | Une vulnérabilité sans correctif publié est exclue du seuil bloquant (`--ignore-unfixed`) mais reste suivie dans le registre d'exceptions. ZAP en mode baseline est passif : il ne remplace pas un test d'intrusion. |

### IQ4 : temps de réponse p95 et taux d'erreur sous charge

| Rubrique | Contenu |
|---|---|
| Caractéristique visée | Efficacité de performance (**comportement temporel**, **capacité**) et fiabilité (**disponibilité**). |
| Définition mesurable | Sous un profil de charge fixé, **p95 de la durée des requêtes HTTP** sur les parcours « consulter le catalogue » et « publier un article », et **taux de requêtes en erreur** (statut ≥ 500 ou échec réseau). |
| Outil et emplacement | k6 (scénario versionné dans `tests/load/`) lancé après le déploiement sur EKS, de façon optionnelle en CI (déclenchement manuel) et en démonstration. Les histogrammes de durée exposés sur `/metrics` (Prometheus) et affichés dans Grafana donnent la vue côté serveur ; les `thresholds` k6 donnent la vue côté client. |
| Seuil cible | p95 ≤ 300 ms et taux d'erreur < 0,1 % à la charge nominale. |
| Seuil bloquant | p95 > 800 ms **ou** taux d'erreur ≥ 1 % : échec du test k6, pas de promotion de la version. |
| Action en cas de dépassement | Lire les traces dans Grafana (CPU et mémoire des pods, latence par route, pool de connexions PostgreSQL), corriger, puis rejouer le même scénario. Une dégradation sans correction immédiate crée une carte de dette technique « performance ». |
| Hypothèse à calibrer | Les valeurs ci-dessus sont des hypothèses de départ. Le profil (nombre d'utilisateurs virtuels, durée, montée en charge) et les seuils seront fixés après une première mesure de référence sur 2 nœuds `t3.medium` et une base `db.t3.micro` (carte S4-01), puis figés dans le script k6. |

## 3. Comment le suivi évite l'accumulation de dette technique

La dette technique se forme quand un écart de qualité est accepté « pour l'instant » sans être tracé ni remboursé. Chaque indicateur agit à un endroit précis de ce mécanisme.

| Indicateur | Forme de dette évitée | Mécanisme |
|---|---|---|
| IQ1 | Dette de tests : code que personne n'ose modifier. | La quality gate s'applique au **nouveau code** : on ne peut pas ajouter de logique métier non testée, même si l'historique est faible. Les règles du contrôle automatique sont les plus susceptibles d'évoluer (nouveaux motifs de refus, enchères), donc les plus coûteuses à laisser sans filet. |
| IQ2 | Dette de conception et de lisibilité : fonctions complexes, duplication. | Le seuil sur le nouveau code stoppe l'accumulation ; le suivi du ratio global détecte la dérive de l'existant. Le remboursement est planifié (10 % de la capacité) au lieu d'être renvoyé à plus tard. |
| IQ3 | Dette de sécurité : dépendances obsolètes, images périmées. | Dependabot et Trivy transforment la mise à jour en petits changements réguliers plutôt qu'en migration lourde. Le registre d'exceptions datées empêche qu'un risque accepté devienne un risque oublié. |
| IQ4 | Dette de performance et de capacité : dégradation progressive, découverte tardive. | Le même scénario k6 est rejoué à chaque jalon ; la comparaison avec la mesure de référence révèle une régression avant qu'un utilisateur la subisse. |

Trois règles de gouvernance complètent le dispositif :

1. **Aucune exception silencieuse.** Un seuil bloquant ne se contourne que par une exception écrite (qui, pourquoi, mesure compensatoire, date de réexamen).
2. **Revue à chaque fin de sprint.** Les quatre valeurs sont relevées dans le tableau ci-dessous ; une tendance qui se dégrade sur deux sprints déclenche une action, même si les seuils ne sont pas franchis.
3. **La dette est visible dans le backlog.** Les écarts à la cible deviennent des cartes étiquetées `dette-technique`, avec une estimation, au même titre qu'une fonctionnalité.

## 4. Relevés

| Date | Sprint | IQ1 couverture du domaine | IQ2 maintenabilité | IQ3 vulnérabilités critiques ou hautes | IQ4 p95 et erreurs | Commentaire |
|---|---|---|---|---|---|---|
| 14/12/2026 | S2 | Pas encore de code métier | Pas encore d'analyse | **49** dans les images, corrigées le jour même | Pas de mesure | Trivy bloque les images : npm retiré, paquets Alpine mis à jour |
| 15/12/2026 | S2 | 77,1 % (tout le code, SonarCloud) | Quality gate passée, 0 problème, duplication 4,8 % | 0 | p95 ≈ 4,8 ms sur les sondes, sans charge | Premier relevé SonarCloud. Mesure IQ4 non représentative |
| 26/12/2026 | S3 | **100 % des lignes, 98 % des branches** | Quality gate passée sur `main` et sur chaque PR | **0** | **À mesurer sur EKS** | Voir l'analyse ci-dessous |

**Périmètre d'IQ1 le 26/12** (Vitest, tests unitaires et d'intégration) : règles du contrôle automatique et des photos, construction des événements, analyse et consommation de `article.publie`. Soit 65 lignes sur 65 et 64 branches sur 65.

## 5. Analyse au 26/12/2026

### Écart aux seuils

| Indicateur | Mesure | Cible | Bloquant | Écart | Action corrective |
|---|---|---|---|---|---|
| IQ1 | 100 % des lignes, 98 % des branches | ≥ 85 % | < 80 % (nouveau code) | Aucun | Garder la règle : un bug corrigé = un test |
| IQ2 | Quality gate passée | Note A, duplication ≤ 3 % | Note < A, duplication > 3 % (nouveau code) | Duplication globale au-dessus de la cible au relevé du 15/12 (4,8 %) | Relever la valeur globale sur SonarCloud ; factoriser les configurations de test (ci-dessous) |
| IQ3 | 0 | 0 | ≥ 1 | Aucun | 1 alerte **faible** suivie : `minimatch`, dépendance de développement |
| IQ4 | Scripts prêts, essayés en local | p95 ≤ 300 ms, erreurs < 0,1 % | p95 > 800 ms ou erreurs ≥ 1 % | **Non mesuré sur EKS** | `./scripts/load-test.sh` à la prochaine session |

Couverture de chaque composant (lignes / branches) : catalog-service 99 % / 90 %, notification-service 100 % / 95 %, nest-common 97 % / 75 %.

### Ce que les indicateurs ont déjà évité

| Fait | Indicateur | Effet |
|---|---|---|
| 14/12 : 49 CVE dans les images | IQ3 | Aucune image vulnérable n'est arrivée dans ECR |
| 17/12 : quality gate refusée à 3,7 % de duplication sur la PR #50 | IQ2 | Configuration de l'authentification factorisée dans `AuthModule.forRootFromConfig` au lieu d'être copiée dans chaque service |
| 17/12 : alerte CodeQL (ReDoS) sur la détection d'e-mails | IQ3 | Expression bornée et test de temps d'exécution, avant fusion |
| 26/12 : alerte ZAP de niveau moyen | IQ3 | Content-Security-Policy ajoutée au front |

### Dette technique identifiée

Du plus au moins prioritaire. Efforts estimés.

| Dette | Conséquence | Remboursement | Effort |
|---|---|---|---|
| Aucune alerte sur les métriques | Une panne n'est vue que si quelqu'un regarde Grafana | Alertmanager, alertes sur 5xx, p95 et outbox (action A10 du [plan de remédiation](../remediation/README.md)) | 4 j avec les journaux |
| Aucun écran de modération pour les articles en revue manuelle | Un article `MANUAL_REVIEW` reste bloqué | Écran et route réservés au rôle `admin` | 3 j |
| Branches peu testées dans `nest-common` (75 %) | Cas d'erreur de RabbitMQ et de configuration mal couverts, dans un paquet utilisé par tous les services | Tests des reconnexions et des options invalides | 1 j |
| Préparation des tests d'intégration semblable dans les deux services | Duplication, corrections à faire deux fois | Outils de test communs dans un paquet partagé | 1 j |
| Versions majeures reportées jusqu'au rendu (TypeScript 7, ESLint 10, Node 26) | Écart qui se creuse, correctifs à venir manqués | Mise à jour juste après le rendu, une PR par version | 2 j |
| Migrations lancées au démarrage de chaque pod | Deux pods peuvent migrer en même temps ; le second échoue puis réessaie | Job Helm avant le déploiement (`DB_MIGRATIONS=skip`, déjà pris en charge) | 0,5 j |

### Axes d'amélioration

1. **Mesurer IQ4 sur EKS**, puis figer le profil de charge comme référence.
2. **Rendre la disponibilité mesurable** : sans alerte ni conservation des métriques, IQ4 ne dit rien entre deux tests de charge.
3. **Consacrer 10 % de la capacité du sprint suivant** à la dette ci-dessus (règle de la fiche IQ2), en commençant par les alertes.
