# Script de la voix off

Carte S4-07 · **Version 1 du 26/12/2026**, à relire à voix haute et à reformuler avec tes mots. Environ 1 400 mots, soit **10 à 11 minutes de voix** à 135 mots par minute, et 14 à 15 minutes avec les plans filmés et les silences de la démonstration. Il reste donc de la marge sous les 20 minutes pour développer les passages que tu maîtrises le mieux. Les durées indiquées par chapitre sont celles du storyboard.

- **[À MESURER]** : valeur à compléter après la session AWS. Ne pas enregistrer ce passage avant.
- *En italique* : ce qui est à l'écran. Numéros de plan : [plans-a-filmer.md](plans-a-filmer.md). Slides : support visuel S4-06.

## 0. Introduction (0:45)

*Slide 1, puis slide 2.*

> Collector.shop met en relation des particuliers qui vendent et achètent des objets de collection. La plateforme prend 5 % sur chaque transaction.
>
> Je suis Lead Developer du projet. Ma mission : mettre en place le processus qualité, réaliser un premier POC, puis dire ce qu'il reste à sécuriser avant l'ouverture.
>
> J'ai travaillé dans un environnement contraint : un AWS Academy Learner Lab, sans création de rôle IAM, sans nom de domaine, avec une infrastructure détruite à la fin de chaque session. Vous verrez que ces contraintes expliquent beaucoup de mes décisions.

## 1. Processus qualité (3:00) — C6, C7, C9

*Slide 3 : les 4 indicateurs.*

> Je pilote la qualité avec quatre indicateurs, tirés de la norme ISO 25010. Chacun a une cible et un seuil bloquant.
>
> Le premier est la couverture de tests de la logique métier. Elle est de 100 % des lignes et 98 % des branches.
>
> Le deuxième est la maintenabilité, mesurée par SonarCloud à chaque pull request.

*Plan 0-07 : tableau de bord SonarCloud.*

> Ce n'est pas un indicateur décoratif. Le 17 décembre, la quality gate a refusé une pull request, à cause de 3,7 % de code dupliqué. J'ai factorisé la configuration de l'authentification dans un module partagé, au lieu de la copier dans chaque service. C'est comme ça que la dette technique ne s'accumule pas : on la refuse à l'entrée.
>
> Le troisième indicateur est le nombre de vulnérabilités critiques ou hautes : zéro aujourd'hui, et j'y reviendrai.
>
> Le quatrième est le temps de réponse sous charge. Il se mesure sur l'environnement réel, dans la démonstration.

*Slide 4 : politique de tests.*

> La politique de tests précise les types de tests, les outils, le moment où ils s'exécutent et le responsable. Deux types au moins devaient être appliqués : il y en a cinq dans le POC. Les tests unitaires et d'intégration, les tests d'acceptation, les analyses de sécurité, l'analyse dynamique et le test de charge.
>
> Les 52 tests d'acceptation reprennent les scénarios Gherkin du backlog, un pour un. Ils démarrent les deux services ensemble, avec une vraie base PostgreSQL, un vrai RabbitMQ et un vrai stockage de fichiers.

*Rapport de recette dans le résumé du job `integration-tests`.*

> À chaque pull request, la CI produit ce rapport de recette, lisible par la maîtrise d'ouvrage.

*Slide 5 : compétences.*

> Enfin, les compétences. J'ai évalué cinq profils sur dix-huit compétences. L'écart le plus pénalisant est Kubernetes : nos développeurs sont au niveau 1, la livraison repose donc sur une seule personne.
>
> L'action retenue est une formation de trois jours, « Kubernetes et EKS pour développeurs », avec 70 % de pratique. L'évaluation est concrète : déployer une application avec Helm, diagnostiquer une panne et revenir en arrière. Le niveau est revérifié soixante jours plus tard, sur le projet.

## 2. Architecture et décisions (2:00) — C2

*Slide 6 : architecture du POC.*

> Le POC comprend un front React et deux services NestJS. Le service catalogue reçoit les articles et les contrôle. Le service notification prévient les acheteurs.
>
> Ils ne s'appellent jamais directement. Quand un article est publié, le catalogue émet un événement dans RabbitMQ, et le service notification le consomme. Chaque service a sa propre base. On pourra donc ajouter un service anti-fraude ou des enchères sans toucher aux services existants.
>
> Que se passe-t-il si RabbitMQ tombe ? L'événement est d'abord enregistré dans la base, dans la même transaction que l'article. Il part dès que RabbitMQ revient. C'est le modèle de l'outbox transactionnelle. Côté réception, un événement livré deux fois ne crée qu'une seule notification.

*Slide 7 : décisions.*

> Chaque décision structurante est tracée dans un ADR. Trois exemples. L'hébergement est passé d'Azure à AWS, faute d'abonnement. J'ai écarté Ingress NGINX, en fin de vie depuis mars 2026, au profit d'un équilibreur de charge managé. Et les photos vont directement du navigateur vers S3, par une URL signée : elles ne traversent jamais mes services.

## 3. Expérimentation (3:00) — C1

*Slide 8 : protocole.*

> Avant de développer, j'ai vérifié que chaque brique fonctionnait dans le lab. La méthode est toujours la même : une hypothèse, un environnement décrit, des étapes reproductibles, une mesure et une décision.

*Plans A-02 et A-04, accélérés.*

> Première hypothèse : Terraform peut tout recréer à chaque session. Confirmée : trente ressources en quinze minutes, dont dix pour le cluster. Difficulté rencontrée : une règle du lab, invisible dans la documentation, bloquait la création des buckets S3. J'ai contourné le problème, et je l'ai documenté.

*Plan A-07 : avertissement, puis page en HTTPS.*

> Deuxième hypothèse, la plus risquée : peut-on se connecter de façon sécurisée sans nom de domaine ? Le protocole PKCE exige un contexte sécurisé. J'ai importé un certificat auto-signé dans AWS. Le navigateur affiche un avertissement, mais la connexion complète avec Keycloak fonctionne.

*Plans B-03 à B-05.*

> Troisième hypothèse : RabbitMQ ne perd aucun message. J'en ai envoyé mille, en arrêtant le consommateur, puis en supprimant le serveur lui-même. Résultat : mille messages reçus, zéro perdu, avec une latence médiane de 6,5 millisecondes.

*Slide 9 : tableau des décisions.*

> Chaque essai se termine par une décision argumentée. Keycloak est retenu plutôt que Cognito, pour ses rôles et sa portabilité. RabbitMQ est retenu, avec Amazon MQ comme évolution managée. Les images Bitnami sont écartées, car leur catalogue gratuit a été fortement réduit.
>
> L'expérimentation a aussi montré une limite : la mémoire des nœuds. J'en ai tenu compte pour la suite.

## 4. Pipeline CI/CD (3:00) — C4

*Slide 10 : schéma du pipeline.*

> Du commit à la mise en ligne, tout est automatisé. Sur une pull request, la CI vérifie les messages de commit, les secrets, le style, les tests, la qualité, les images, l'infrastructure et les charts Helm. Un seul contrôle rouge empêche la fusion.

*Plan 0-05 : tableau Trivy en échec.*

> Voici un cas réel. Le 14 décembre, Trivy a bloqué mes images : 49 vulnérabilités hautes ou critiques. Près de la moitié venaient de npm, présent dans l'image alors qu'il ne sert pas à l'exécution. Je l'ai retiré, j'ai mis à jour les paquets système, et le scan est passé à zéro.

*Plan 0-10 : `cd.yml`, SHA épinglé.*

> La chaîne elle-même est protégée. En mars 2026, l'action Trivy a été compromise : ses étiquettes de version pointaient vers du code malveillant. Mes actions de sécurité sont donc épinglées par l'empreinte exacte du commit.

*Plan C-03 : CD en cours.*

> Après la fusion, l'image est reconstruite, scannée de nouveau, puis poussée avec l'identifiant du commit comme étiquette. Helm la déploie sur EKS. Si les nouveaux pods ne deviennent pas prêts, il revient seul à la version précédente.
>
> Ensuite, un test vérifie l'application par son adresse publique : la bonne version répond, le catalogue s'affiche, et un appel sans jeton est refusé. Enfin, OWASP ZAP analyse l'application en ligne.
>
> Du merge à la mise en ligne, il faut **[À MESURER]** minutes.

## 5. Démonstration (4:00) — C3, C5

*Plan D-04, première partie : acheteur, centres d'intérêt.*

> Place à la fonctionnalité. À droite, une acheteuse s'intéresse aux monnaies.

*Plan D-01, avec un numéro de téléphone dans la description.*

> À gauche, un vendeur publie une pièce, avec une photo. Dans la description, il a laissé son numéro de téléphone, ce qui permettrait de contourner la commission. Le contrôle automatique refuse l'article et explique pourquoi.
>
> Le vendeur corrige. L'article est contrôlé de nouveau, et cette fois, il est en vente.

*Plan D-04, seconde partie : notification.*

> L'acheteuse reçoit aussitôt la notification.

*Plan D-03 : revue manuelle.*

> Troisième issue possible : un prix plus de dix fois supérieur à la médiane de la catégorie. L'article n'est ni accepté ni refusé, il est mis en revue pour qu'une personne le vérifie.

*Plan D-06 : k6, HPA et Grafana côte à côte.*

> Voyons maintenant si l'environnement tient la charge. Il est entièrement managé : EKS, RDS, S3. Chaque composant a au moins deux pods, répartis sur deux zones.
>
> Je monte à **[À MESURER : 60]** requêtes par seconde. Le processeur dépasse 70 % de sa réservation, et Kubernetes ajoute des pods : de deux à **[À MESURER]**.
>
> Au milieu du test, je supprime un pod. *(laisser 5 secondes)* Le trafic continue sur les autres, et Kubernetes le remplace.
>
> Résultat : un temps de réponse de **[À MESURER]** millisecondes au 95e centile, pour une cible de 300, et **[À MESURER]** % d'erreurs.

## 6. Sécurité et remédiation (2:00) — C8

*Slide 12 : mesures en place.*

> Plusieurs bonnes pratiques sont déjà dans le POC. L'authentification par Keycloak, avec un contrôle du rôle et de la propriété. Des conteneurs sans privilège, en lecture seule. Et des flux réseau en liste blanche : seul le catalogue peut joindre AWS.

*Plan D-07 : rapport ZAP.*

> L'analyse ZAP a signalé une alerte moyenne : l'absence de politique de sécurité du contenu. Je l'ai ajoutée, et l'alerte a disparu.

*Slide 13 : risques et plan.*

> Reste ce qui n'est pas acceptable en production. J'ai évalué treize risques, dont quatre critiques. Les droits AWS sont partagés entre les composants. Le certificat n'est pas reconnu. Rien ne limite le débit des requêtes. Et la base n'est pas sauvegardée.
>
> Le plan compte quatorze actions, avec pour chacune un effort et un résultat vérifiable. Les huit premières, environ quinze jours de travail, sont obligatoires avant l'ouverture au public. Je commence par un rôle AWS par service, un vrai nom de domaine, un pare-feu applicatif et des sauvegardes testées.

## 7. Bilan (0:45)

*Slide 14.*

> En résumé : un processus qualité mesuré, un POC déployé sur un environnement managé, une fonctionnalité métier testée scénario par scénario, et un plan clair pour passer en production.
>
> Si c'était à refaire, je déploierais les services ensemble sur AWS plus tôt : c'est là que se cachent les vraies surprises.
>
> Merci de votre attention.

## Correspondance avec la grille

| Critère | Chapitre | Preuve principale à l'écran |
|---|---|---|
| C1 Expérimentation | 3 | Terraform, page HTTPS, test RabbitMQ, tableau des décisions |
| C2 Qualité technique | 2 | Architecture, outbox, ADR |
| C3 Fonctionnalité métier | 5 | Refus, correction, publication, notification |
| C4 CI/CD | 4 | Schéma, Trivy bloquant, déploiement en direct |
| C5 Environnement | 5 | HPA, suppression d'un pod, Grafana |
| C6 Indicateurs | 1, 5 | Quatre indicateurs, SonarCloud, p95 mesuré |
| C7 Tests | 1 | Politique, rapport de recette |
| C8 Remédiation | 6 | ZAP, matrice des risques, plan d'actions |
| C9 Compétences | 1 | Matrice, formation détaillée |
| C10 Présentation | Toute la vidéo | Rythme, lisibilité, sous-titres |

## Avant d'enregistrer

1. Compléter les passages **[À MESURER]** avec `rapport.md` du test de charge.
2. Adapter les phrases à la première personne : ce que tu as fait seul, ce que tu as fait avec un assistant, si l'école demande de le préciser.
3. Vérifier la phrase du bilan « si c'était à refaire » : elle doit être ton avis, pas le mien.
4. Lire une fois à voix haute avec un chronomètre.
