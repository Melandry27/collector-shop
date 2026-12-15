# Expérimentation : RabbitMQ sur EKS (S2-04)

Critères visés : C1 (protocole), C2 (communication interservices, orchestration). Essai du 15/12/2026, Learner Lab (EKS 1.37, us-east-1).

## 1. Objectif et hypothèses

| # | Hypothèse | Verdict |
|---|---|---|
| H1 | L'opérateur officiel déploie un RabbitMQ persistant (gp3) sur EKS | Confirmée (cert-manager requis) |
| H2 | Le broker ne perd aucun message persistant en fonctionnement nominal | Confirmée (1 000 / 1 000) |
| H3 | Un consommateur arrêté retrouve tous les messages publiés pendant son absence | Confirmée (1 000 / 1 000) |
| H4 | Les messages d'une file survivent à la suppression du pod RabbitMQ | Confirmée (1 000 / 1 000) |

## 2. Environnement

RabbitMQ Cluster Operator **v2.23.3** ; RabbitMQ **4.3.4** ; cert-manager **v1.21.3** ; PerfTest **2.26.0** (`pivotalrabbitmq/perf-test`, Job Kubernetes) ; 1 réplica, requests 250 m CPU / 512 Mi, limite mémoire 1 Gi ; PVC gp3 10 Gi (EBS CSI) ; 2 nœuds t3.medium.

## 3. Architecture

```mermaid
flowchart LR
  P[Producteur<br/>catalog-service, S3-04] -->|article.publie<br/>persistant + confirmation| X{{Exchange topic<br/>collector.events}}
  X -->|article.publie| Q[(File quorum durable<br/>notification.article-publie<br/>PVC gp3 10 Gi)]
  Q -->|acquittement manuel| C[Consommateur<br/>notification-service, S3-04]
  OP[RabbitMQ Cluster Operator] --> Q
```

## 4. Étapes

Voir `infra/platform/rabbitmq/README.md` : cert-manager, opérateur, `RabbitmqCluster`, import des définitions (exchange, file, binding), puis trois Jobs PerfTest. Paramètres communs : messages persistants (`--flag persistent`), 1 Kio, confirmations éditeur (`--confirm 100`), acquittement manuel (défaut de PerfTest sans `--autoack`), `--qos 50`, file et exchange pré-déclarés (`--predeclared`).

## 5. Résultats

| Mesure | Résultat |
|---|---|
| Installation de l'opérateur | 12 s pour l'application ; Ready après installation de cert-manager (21 s) |
| `RabbitmqCluster` Ready (CR appliquée → AllReplicasReady) | **64 s** ; PVC gp3 10 Gi lié |
| Topologie | exchange `collector.events` (topic, durable) ; file `notification.article-publie` (quorum, durable) ; binding `article.publie` |
| **a) 1 000 messages à 500 msg/s** | publiés 1 000, confirmés 1 000 (0 nack), reçus 1 000, **perdus 0**, file à 0. Débit moyen 464 msg/s. Latence consommateur min / médiane / p95 / p99 / max : 4,4 / **6,5** / 10,3 / **29,4** / 32,2 ms. Latence de confirmation éditeur : médiane 6,2 ms, p99 21,0 ms |
| **b) consommateur arrêté pendant la publication** | 1 000 messages publiés et confirmés ; **1 000 en file** (ready) avec consommateur absent ; consommateur relancé : **1 000 reçus**, file à 0 (rattrapage à 3 597 msg/s ; latence 31 s = âge du retard, non représentative) |
| **c) pod RabbitMQ supprimé avec 1 000 messages en file** | pod recréé, de nouveau Ready en **69 s**, même PVC ; **1 000 messages conservés** ; consommés ensuite : 1 000, file à 0 (3 389 msg/s) |

Les latences sont celles d'un seul producteur à débit limité (500 msg/s) ; ce n'est pas une mesure de capacité maximale.

## 6. Difficultés rencontrées

| Difficulté | Cause | Solution |
|---|---|---|
| Opérateur bloqué en `ContainerCreating` | Le manifeste v2.23.3 déclare des ressources cert-manager (`Certificate`, `Issuer`) et monte le Secret `cluster-operator-webhook-server-cert` | Installation de cert-manager v1.21.3 (manifeste officiel, version épinglée) avant l'opérateur, puis réapplication |
| `rabbitmqctl import_definitions` refuse stdin | La commande exige un chemin de fichier | Copie du JSON dans `/var/lib/rabbitmq` (le système de fichiers racine du conteneur est en lecture seule) puis import |
| Job PerfTest : `Unable to access jarfile` | UID 1000 imposé, différent de l'utilisateur de l'image | UID de l'image conservé (seccomp, suppression des capacités et pas d'élévation de privilèges maintenus) |

## 7. Limites

1 réplica : la perte du nœud entraîne une indisponibilité jusqu'au redémarrage du pod (69 s mesurées) ; la durabilité vient du volume EBS, pas de la réplication. Pas de TLS entre services et broker. Le Secret `rabbitmq-default-user` est partagé. Mesures faites avec PerfTest, pas avec le code NestJS : producteur et consommateur applicatifs viendront en **S3-04**.

## 8. Décision et comparaison

**Adopté : RabbitMQ via l'opérateur officiel**, exchange topic `collector.events`.

- **Amazon MQ pour RabbitMQ** (non testé) : broker managé, haute disponibilité et mises à jour déléguées, mais coût continu et temps de provisionnement, à vérifier dans le Learner Lab. Même protocole AMQP : la bascule serait un changement d'URL, ce qui fait d'Amazon MQ la cible naturelle sur un compte complet.
- **SNS + SQS** (non testés) : services entièrement managés et sans broker à exploiter, mais la sémantique du topic exchange (clés de routage à motifs, découplage des futurs consommateurs comme enchères, live, bot) se reconstitue avec des politiques de filtre ; protocole propriétaire, donc couplage plus fort à AWS et tests locaux moins fidèles.
- Choix retenu pour le POC : exigence de routage par motifs, de persistance démontrée (H2 à H4) et de portabilité des contrats d'événements (`packages/contracts`).
