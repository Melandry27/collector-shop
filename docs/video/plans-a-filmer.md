# Plans à filmer

Liste des captures, session par session. Cocher au fil de l'eau et noter le nom du fichier rangé dans Google Drive (`rushes/<session>/`). Chaque plan renvoie au chapitre du [storyboard](storyboard.md).

## Règles de capture

- **Outil** : OBS Studio (gratuit), ou la Xbox Game Bar de Windows (Win + Alt + R) pour un plan rapide.
- **Format** : 1920 × 1080, 30 images/s. Zoom du navigateur et du terminal à 125 % ou 150 % pour que le texte reste lisible en vidéo.
- **Cohérence** : même thème (sombre) dans le terminal, VS Code et GitHub ; fenêtres en plein écran ; notifications Windows désactivées (mode Ne pas déranger).
- **Rythme** : filmer plus long que nécessaire (5 s avant, 5 s après) ; les plans longs (`terraform apply`, k6) seront accélérés au montage.
- **Confidentialité (obligatoire)** : ne jamais afficher `~/.aws/credentials`, un jeton (SonarCloud, GitHub, AWS), le contenu d'un secret Kubernetes ou d'un secret Secrets Manager, ni le mot de passe RDS. Utiliser un profil de navigateur dédié, sans favoris ni onglets personnels. En cas de doute, flouter au montage.
- **Nommage** : `<session>-<numéro>-<sujet>.mp4`, par exemple `A-03-kubectl-get-nodes.mp4`.

## Maintenant (sans AWS)

Ces plans s'appuient sur des choses qui existent déjà.

| # | Plan | Chapitre | Fichier |
|---|---|---|---|
| 0-01 | Tableau Trello : vue d'ensemble des sprints | 0, 7 | |
| 0-02 | Dépôt GitHub : arborescence, README avec badges | 2 | |
| 0-03 | Documents rendus sur GitHub : schéma d'architecture, schéma CI/CD, cycle DevSecOps | 1, 2, 4 | |
| 0-04 | PR #37, onglet *Checks* : la liste des vérifications | 4 | |
| 0-05 | Exécution CI du 14/12 où le job `images (web-app)` échoue : tableau Trivy des CVE (Actions → CI → exécution du 14/12) | 4 | |
| 0-06 | La même PR après correction : tous les jobs verts | 4 | |
| 0-07 | Tableau de bord SonarCloud : quality gate, couverture, duplication | 1 | |
| 0-08 | Onglet *Security* du dépôt : alertes de code scanning (Trivy, CodeQL) | 6 | |
| 0-09 | PR Dependabot fermées avec leur commentaire, puis `dependabot.yml` et ses règles `ignore` | 1 | |
| 0-10 | VS Code : `.trivyignore.yaml` (écarts justifiés), `cd.yml` (SHA épinglés) | 4, 6 | |
| 0-11 | Application en local (`docker compose --profile apps up`) : page d'accueil, `/health` | 2 | |

## Session A — Infrastructure, HTTPS, premier push ECR (S2-01, S2-02, S2-08)

| # | Plan | Chapitre | Fichier |
|---|---|---|---|
| A-01 | `./scripts/session-start.sh` : identité, LabRole, versions EKS | 3 | |
| A-02 | `terraform apply` du socle puis de `environments/dev`, **avec `time`** (à accélérer) | 3 | |
| A-03 | Console AWS : cluster EKS actif, onglet *Compute* (2 nœuds) | 3, 5 | |
| A-04 | `kubectl get nodes -o wide`, puis `kubectl describe node \| grep -i pods` (110 pods) | 3 | |
| A-05 | `kubectl get pods -n kube-system` et `kubectl top nodes` (metrics-server) | 3 | |
| A-06 | Installation de AWS Load Balancer Controller, Ingress de démonstration | 3 | |
| A-07 | Navigateur : avertissement de certificat, puis page servie en HTTPS sur le nom de l'ALB | 3 | |
| A-08 | Console ACM : certificat importé ; console EC2 : ALB et écouteurs 80 → 443 | 3 | |
| A-09 | `./scripts/session-start.sh --github-secrets` (sans afficher les valeurs), puis relance du CD | 4 | |
| A-10 | Exécution `cd.yml` verte, puis console ECR : 3 dépôts, tag = SHA, résultat du scan | 4 | |
| A-11 | `./scripts/session-end.sh` puis `terraform destroy`, console vide | 3 | |

## Session B — Keycloak et RabbitMQ (S2-03, S2-04)

| # | Plan | Chapitre | Fichier |
|---|---|---|---|
| B-01 | Console d'administration Keycloak : realm `collector`, rôles, clients | 3 | |
| B-02 | Script d'obtention d'un jeton et de vérification avec la JWKS (jeton tronqué à l'écran) | 3 | |
| B-03 | Interface de gestion RabbitMQ : exchange `collector.events`, file durable | 3 | |
| B-04 | Publication de 1 000 messages, consommateur arrêté puis relancé : compteurs | 3 | |
| B-05 | Suppression du pod RabbitMQ, redémarrage, messages conservés | 3 | |

## Session C — Monitoring, déploiement Helm, disponibilité (S2-05, S3-07, S3-08)

| # | Plan | Chapitre | Fichier |
|---|---|---|---|
| C-01 | Grafana : tableau de bord des services (requêtes/s, p95, erreurs, CPU, mémoire) | 1, 5 | |
| C-02 | Prometheus : cibles `ServiceMonitor` à l'état *UP* | 3 | |
| C-03 | Fusion d'une PR → CI → CD → `helm upgrade` → nouvelle version en ligne | 4 | |
| C-04 | Suppression d'un pod : Kubernetes le recrée sans interruption (probes, réplicas) | 5 | |

## Session D — Démonstration complète, charge, DAST (S3-05, S4-01, S4-02)

| # | Plan | Chapitre | Fichier |
|---|---|---|---|
| D-01 | Vendeur : connexion Keycloak, publication d'un article avec photos → accepté | 5 | |
| D-02 | Prix à 0 € → refusé avec le motif `ABNORMAL_PRICE` | 5 | |
| D-03 | Prix supérieur à 10 fois la médiane → revue manuelle | 5 | |
| D-04 | Acheteur : centres d'intérêt, notification reçue | 5 | |
| D-05 | Visiteur sans compte : catalogue ; tentative d'accès à la publication → 401/403 | 5, 6 | |
| D-06 | k6 en direct + `kubectl get hpa -w` + Grafana côte à côte : ajout de pods | 5 | |
| D-07 | Rapport OWASP ZAP | 6 | |
