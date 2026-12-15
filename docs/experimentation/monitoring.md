# Expérimentation : observabilité Prometheus et Grafana (S2-05)

Critères visés : C2 (observabilité), C5 (environnement managé exploité), C10 (démonstration). Essai du 15/12/2026, Learner Lab (EKS 1.37, 2 × t3.medium).

## 1. Objectif et hypothèses

| # | Hypothèse | Verdict |
|---|---|---|
| H1 | kube-prometheus-stack tient sur les 2 nœuds déjà chargés avec des ressources réduites | Confirmée (≈ 43 m CPU, 846 Mi pour 8 pods) |
| H2 | `catalog-service` démarre depuis ECR avec ses seules valeurs par défaut et expose `/metrics` | Confirmée (après réglage de l'UID) |
| H3 | Les métriques de l'application, de RabbitMQ et des pods alimentent un tableau de bord versionné | Confirmée |

## 2. Environnement et versions

kube-prometheus-stack **96.2.2** (Prometheus Operator v0.95.2) ; Grafana **13.4.0** ; image `catalog-service` tag SHA de `main` (739f14c) ; Prometheus : rétention 24 h, limite 1 Go, sans volume ; Alertmanager désactivé ; composants du plan de contrôle EKS (`kubeControllerManager`, `kubeScheduler`, `kubeEtcd`, `kubeProxy`) désactivés car non joignables.

## 3. Architecture

```mermaid
flowchart LR
  subgraph collector
    CAT[catalog-service<br/>/metrics]
  end
  subgraph rabbitmq
    RMQ[RabbitMQ<br/>:15692]
  end
  SM1[ServiceMonitor<br/>catalog-service] --> CAT
  SM2[ServiceMonitor<br/>rabbitmq] --> RMQ
  P[Prometheus<br/>rétention 24 h] --> SM1
  P --> SM2
  P -->|kubelet cAdvisor,<br/>kube-state-metrics, node-exporter| K[Cluster]
  G[Grafana<br/>dashboard par ConfigMap] -->|datasource| P
  U[Poste, port-forward 3000] --> G
```

## 4. Étapes

Voir `infra/platform/monitoring/README.md` : Secret `grafana-admin` généré, chart, `catalog-service` + ServiceMonitors, dashboard (ConfigMap au label `grafana_dashboard`), `port-forward`. Trafic de test : pod `curlimages/curl` bouclant sur `/health`, `/health/live`, `/api/catalog` et une route inconnue (404), environ 22 requêtes par seconde.

## 5. Résultats

| Mesure | Résultat |
|---|---|
| Installation du chart | **1 min 52 s** (première version), puis mise à jour après correction des sidecars |
| Cibles Prometheus | toutes **UP** : `catalog-service` (1), `rabbitmq` (1), kubelet (6), node-exporter (2), kube-state-metrics, Grafana, opérateur, Prometheus (2), apiserver (2), coredns (2) |
| Débit observé | ≈ 7,4 req/s par route (3 routes en 200 + route inconnue) |
| Latence p95 de `catalog-service` | ≈ **4,8 ms** (histogramme `http_request_duration_seconds`) |
| Erreurs 5xx | 0 (courbe à zéro) ; les 4xx de la route inconnue sont affichées à part |
| Dashboard | `Collector.shop : vue d'ensemble`, 6 panneaux : requêtes/s, latence p95 et p50, erreurs 5xx et 4xx, messages RabbitMQ, CPU et mémoire par pod. Importé automatiquement par le sidecar (uid `collector-overview`), requête Prometheus via Grafana : HTTP 200 |
| Empreinte de la stack | ≈ 43 m CPU, 846 Mi de mémoire (8 pods) |

## 6. Difficultés rencontrées

| Difficulté | Cause | Solution |
|---|---|---|
| Grafana en `CrashLoopBackOff` (1/3) | Les deux sidecars (dashboards, datasources) étaient tués par OOM à 96 Mi | Limite à 192 Mi (requests 64 Mi) |
| `catalog-service` en `CreateContainerConfigError` | L'image déclare `USER node` (non numérique) : `runAsNonRoot` ne peut pas le vérifier | `runAsUser: 1000` (utilisateur `node` de l'image) |
| Aucune variable obligatoire à fournir | Toutes les variables de `catalog-service` ont une valeur par défaut | `APP_VERSION` ajoutée pour exposer le SHA déployé |
| Conteneur `grafana` tué par OOM (1 restart, coupure du `port-forward`) | Limite à 256 Mi pour 218 Mi utilisés au repos | Limite à 512 Mi (requests inchangées à 128 Mi) |
| Datasource « Alertmanager » visible dans Grafana | Fournie par le chart alors qu'Alertmanager est désactivé | Sans effet, ignoré |
| Métriques Keycloak non collectées | Port de gestion 9000, `metrics-enabled` à activer et NetworkPolicy de l'opérateur à ouvrir ; redémarrage de Keycloak | Reporté, hors du périmètre « si simple » |

## 7. Limites

Pas de volume : les métriques disparaissent avec le pod Prometheus (rétention 24 h seulement). Pas d'alertes. Grafana n'est joignable que par `port-forward`. Les métriques RabbitMQ sont agrégées (pas de détail par file). Le mot de passe Grafana vit dans un Secret Kubernetes recréé à chaque session.

## 8. Décision

**Adopté : kube-prometheus-stack** (Prometheus, Grafana, ServiceMonitor), conforme à l'outillage décidé pour la brique d'observabilité du POC. Prochaine étape : reprendre ces métriques pour le test de charge k6 et la remédiation (latence, erreurs, saturation mémoire des nœuds).
