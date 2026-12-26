# Analyse de sécurité et plan de remédiation

Carte S4-04 · Critère **C8** (plan priorisé sur les risques critiques, au moins 2 bonnes pratiques de sécurité dans le POC).

État au 26/12/2026. Les mesures notées « à compléter » dépendent de la prochaine session AWS.

## 1. Synthèse

- **Aucune vulnérabilité critique ou haute connue** dans le code, les dépendances de production et les images (section 2).
- **Quatre risques critiques** subsistent, et aucun ne vient du code : droits AWS partagés par tous les composants, certificat sans autorité de confiance, absence de limitation de débit, base sans sauvegarde. Tous viennent du cadre du POC : Learner Lab, pas de nom de domaine, infrastructure détruite à chaque session ([ADR-0004](../adr/0004-learner-lab.md)).
- **Avant toute ouverture au public** : les 8 actions de priorité 1, estimées à **15 jours** de travail (section 5).

## 2. Ce que disent les tests et les métriques

| Source | Périmètre | Résultat | Suite donnée |
|---|---|---|---|
| **Trivy**, images | 3 images | 49 CVE HIGH ou CRITICAL trouvées le 14/12, **0 aujourd'hui** (scan bloquant) | npm retiré des images d'exécution, paquets Alpine mis à jour |
| **Trivy**, configuration | Terraform, Helm, manifestes | 0 HIGH ou CRITICAL non justifié ; 5 écarts acceptés ([.trivyignore.yaml](../../.trivyignore.yaml)) | Risques R1, R8 et R11 |
| **npm audit** | Dépendances de production | 0 vulnérabilité | |
| **npm audit, Dependabot** | Dépendances de développement | `minimatch` par `@nestjs/cli`, niveau faible | Suivi : la version corrigée casse `nest build` |
| **SonarCloud** | Code des services et du front | Quality gate passée sur `main` et sur chaque PR du 26/12 | |
| **CodeQL** | JavaScript, TypeScript, workflows | 1 alerte réelle le 17/12 (ReDoS sur la détection d'e-mails), **corrigée** | Répétitions bornées et test de temps d'exécution |
| **gitleaks** | Historique complet | 0 secret | |
| **OWASP ZAP** | Application complète, en local | 1 alerte moyenne et 2 faibles, puis **0 moyenne et 1 faible** après correction ([détail](../../tests/security/README.md)) | HSTS lié au certificat : risque R2 |
| **Tests d'acceptation** | Matrice rôle × route | 401, 403 et cloisonnement entre vendeurs vérifiés | |
| **k6** | Catalogue et publication | Scripts validés en local. **Mesure sur EKS à compléter** | Risque R3 : saturation possible |
| **Protocole d'expérimentation** | Nœuds et base | Mémoire des nœuds réservée à 63-80 % ; environ 80 connexions PostgreSQL au total | Risques R3 et R9 |
| **Revue du code et de l'architecture** | STRIDE, OWASP Top 10:2021 | Écarts non détectés par les outils | Risques R5, R6, R7, R10, R12 |

## 3. Bonnes pratiques déjà appliquées

| Bonne pratique | Mise en œuvre | Preuve |
|---|---|---|
| Authentification et autorisation | OIDC avec PKCE S256, jetons RS256 de 5 minutes vérifiés par chaque service, contrôle du rôle **et** de la propriété | `packages/nest-common/src/auth`, tests US-08 |
| Chiffrement en transit | HTTPS seul exposé (redirection 80 → 443), TLS vers PostgreSQL, refus des accès S3 en HTTP | Ingress, `smoke-test.sh`, politique du bucket |
| Scan de vulnérabilités bloquant | Secrets, code, dépendances, images, configuration, puis DAST après déploiement | `ci.yml`, `cd.yml` |
| Moindre privilège des conteneurs | Non root, racine en lecture seule, aucune capacité, Pod Security `restricted`, pas de jeton Kubernetes | Chart Helm |
| Cloisonnement réseau | Flux sortants en liste blanche ; seul `catalog-service` peut joindre les métadonnées AWS | `networkpolicy.yaml` |
| Secrets hors du dépôt | Secrets Manager et External Secrets ; mots de passe générés à chaque session | `infra/platform/collector` |
| Validation des entrées | DTO stricts (champ inattendu refusé), requêtes paramétrées, URL S3 signées avec type et taille | `configure-app.ts`, `photo-storage.service.ts` |
| Sécurité du navigateur | Content-Security-Policy sans script en ligne, Permissions-Policy, `no-store` sur les réponses authentifiées | Analyse ZAP |
| Chaîne de livraison | Actions de sécurité épinglées par SHA, étiquettes ECR immuables, secrets limités à l'environment `production` | `cd.yml` |

Les contrôles de déploiement (Pod Security, NetworkPolicy, External Secrets) sont écrits et analysés, mais **restent à valider sur le cluster**.

## 4. Risques

**Criticité = impact × probabilité**, chacun de 1 (faible) à 4 (très élevé), en supposant l'application ouverte au public. 12 et plus : critique ; 8 à 11 : élevé ; 4 à 7 : moyen.

| # | Risque | OWASP 2021 | Impact | Prob. | Criticité | Origine |
|---|---|---|---|---|---|---|
| R1 | **Droits AWS partagés** : un pod compromis (surtout `catalog-service`) obtient LabRole, donc tous les secrets, les photos et l'infrastructure | A01, A05 | 4 | 3 | **12** | Lab : aucun rôle IAM créable |
| R2 | **Certificat auto-signé** : les utilisateurs s'habituent à ignorer l'avertissement, une interception passe inaperçue ; HSTS inopérant ; clé privée dans le state Terraform | A02 | 4 | 3 | **12** | Pas de nom de domaine |
| R3 | **Déni de service** : ni WAF ni limitation de débit. Une rafale de publications ou de lectures épuise les connexions PostgreSQL et le CPU | A04 | 3 | 4 | **12** | Budget, non développé |
| R4 | **Perte de données** : aucune sauvegarde de la base, une seule zone | A05 | 4 | 3 | **12** | Base détruite à chaque session |
| R5 | **Photos non inspectées** : fichier malveillant sous un type déclaré valide, ou position GPS du vendeur dans les métadonnées EXIF (donnée personnelle, RGPD) | A04, A08 | 3 | 3 | **9** | Non développé |
| R6 | **Console d'administration de Keycloak exposée** sur Internet (`/auth/admin`), sans MFA | A05, A07 | 4 | 2 | **8** | Même ALB que l'application |
| R7 | **Compte PostgreSQL unique** et administrateur pour les deux services et Keycloak : une injection dans l'un donne accès aux trois bases. Même constat pour RabbitMQ | A01, A05 | 4 | 2 | **8** | Simplification du POC |
| R8 | **Clés AWS dans les secrets GitHub** : une fuite donne accès au compte pendant la session | A05, A07 | 4 | 2 | **8** | Lab : pas d'OIDC |
| R9 | **Incident non détecté** : aucune alerte (Alertmanager désactivé), métriques perdues avec le pod, pas de journal d'audit ni de CloudTrail | A09 | 2 | 4 | **8** | Ressources des nœuds |
| R10 | **Audience du jeton non vérifiée** : les services acceptent tout jeton signé du realm, quel que soit le client destinataire | A07 | 3 | 2 | **6** | Écart avec l'analyse STRIDE, trouvé à la relecture |
| R11 | **Exposition réseau** : API EKS publique, nœuds en sous-réseaux publics, clés de chiffrement gérées par AWS | A05 | 3 | 2 | **6** | Lab et budget (pas de NAT) |
| R12 | **Contournement du contrôle des coordonnées** : « jean arobase mail point fr » n'est pas détecté, la commission de 5 % est évitée | A04 | 2 | 3 | **6** | Limite connue de la règle |
| R13 | **Connexion PostgreSQL chiffrée sans vérifier le serveur** (`DB_SSL_MODE=require`), trafic interne en HTTP et AMQP | A02 | 3 | 1 | **3** | Simplification du POC |

```mermaid
quadrantChart
  title Criticité (haut) et effort de correction (droite)
  x-axis "Effort faible" --> "Effort élevé"
  y-axis "Criticité moindre" --> "Criticité forte"
  quadrant-1 "À planifier tout de suite"
  quadrant-2 "À faire en premier"
  quadrant-3 "Au fil de l'eau"
  quadrant-4 "À arbitrer"
  R1: [0.66, 0.88]
  R2: [0.10, 0.86]
  R3: [0.42, 0.86]
  R4: [0.24, 0.88]
  R5: [0.82, 0.70]
  R6: [0.24, 0.62]
  R7: [0.40, 0.60]
  R8: [0.14, 0.66]
  R9: [0.60, 0.64]
  R10: [0.10, 0.38]
  R11: [0.72, 0.38]
  R12: [0.58, 0.30]
  R13: [0.16, 0.20]
```

## 5. Plan d'actions

Efforts en jours de développeur, **estimés**. Hypothèse : migration du Learner Lab vers un compte AWS complet, sans laquelle A1, A2 et A5 sont impossibles.

### Priorité 1 : avant l'ouverture au public (15 jours)

| # | Action | Risque | Effort | Résultat vérifiable |
|---|---|---|---|---|
| A1 | Un rôle IAM par service (EKS Pod Identity) : `catalog-service` limité à `photos/*`, External Secrets à `collector/*` ; rôle des nœuds réduit | R1 | 3 j | Un pod sans rôle reçoit `AccessDenied` sur S3 et Secrets Manager |
| A2 | Nom de domaine, certificat ACM validé par DNS, HSTS ; suppression du certificat auto-signé et de sa clé | R2 | 1 j | Note A ou plus sur SSL Labs, alerte ZAP levée |
| A3 | AWS WAF sur l'ALB (règles gérées, limite par adresse IP) et limite par utilisateur sur la publication et les URL d'envoi | R3 | 3 j | k6 : réponses 429 au-delà de la limite, p95 stable pour les autres |
| A4 | Sauvegardes RDS de 7 jours, Multi-AZ, protection contre la suppression ; **restauration testée** | R4 | 2 j | Restauration réussie, durée mesurée |
| A5 | OIDC GitHub → IAM, rôle limité à `main` ; suppression des 3 secrets | R8 | 1 j | Aucune clé AWS dans GitHub |
| A6 | Console de Keycloak hors de l'ALB public (nom d'hôte d'administration interne), MFA pour les administrateurs | R6 | 2 j | `/auth/admin` en 403 depuis Internet |
| A7 | Un compte PostgreSQL et un compte RabbitMQ par service, limités à leur base ou à leur file | R7 | 2,5 j | Le compte `catalog` ne lit pas la base `notification` |
| A8 | Vérification de l'audience du jeton (*audience mapper* Keycloak, option déjà prévue dans `AuthModule`) | R10 | 0,5 j | Test US-08 : jeton d'un autre client → 401 |

A8 passe en priorité 1 malgré une criticité moyenne : l'effort est d'une demi-journée.

### Priorité 2 : dans les 30 jours (11 jours)

| # | Action | Risque | Effort | Résultat vérifiable |
|---|---|---|---|---|
| A9 | Traitement des photos à l'arrivée dans S3 : contenu réel, antivirus, réencodage sans EXIF ; article publié seulement après | R5 | 5 j | Fichier de test EICAR refusé, aucune donnée GPS dans les photos servies |
| A10 | Alertmanager et alertes (5xx, p95, pics de 401 et 403, outbox bloquée, file d'échecs), métriques conservées, journaux centralisés, CloudTrail et GuardDuty | R9 | 4 j | Panne provoquée : alerte reçue en moins de 5 minutes |
| A11 | `DB_SSL_MODE=verify-full` avec l'autorité RDS (déjà pris en charge par le code), TLS sur AMQP | R13 | 2 j | Connexion refusée avec une autre autorité |

### Priorité 3 : dans les 90 jours (12 jours)

| # | Action | Risque | Effort | Résultat vérifiable |
|---|---|---|---|---|
| A12 | Nœuds en sous-réseaux privés (NAT Gateway par zone), API EKS restreinte, clés KMS gérées | R11 | 4 j | `trivy config` sans les exceptions AWS-0039, 0040, 0041, 0132 et 0164 |
| A13 | Détection des coordonnées écrites en toutes lettres, écran de modération pour la revue manuelle | R12 | 5 j | Jeu de 50 descriptions piégées, taux de détection suivi |
| A14 | Signature des images et vérification à l'admission, test d'intrusion externe | Tous | 3 j et prestation | Image non signée refusée par le cluster |

## 6. Coût des mesures AWS

À chiffrer avec le calculateur AWS avant décision. Les postes récurrents qui pèsent le plus sont les NAT Gateway (une par zone), RDS Multi-AZ (environ le double d'une instance simple) et AWS WAF. A1, A5, A7 et A8 n'ajoutent aucun coût d'infrastructure notable : c'est une raison de plus de commencer par elles.

## 7. Données personnelles et paiement

- **RGPD** : les identifiants des vendeurs ne sortent pas du catalogue public (test US-05). Restent à définir : durée de conservation des articles et notifications, suppression de compte, registre des traitements, information sur les photos (A9).
- **PCI DSS** : hors du POC. La cible délègue la saisie de carte au prestataire de paiement, ce qui réduit le périmètre de conformité.

## 8. Suivi

Chaque action devient une carte étiquetée `securite`, avec son résultat vérifiable comme définition de fini. La matrice est revue à chaque fin de sprint, après un incident, et à chaque nouveau service (mise à jour de l'analyse [STRIDE](../process/devsecops.md)). Une exception de sécurité est toujours écrite, justifiée et datée.
