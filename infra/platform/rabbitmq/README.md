# RabbitMQ (S2-04)

RabbitMQ Cluster Operator **v2.23.3** (manifeste officiel, image ghcr.io), RabbitMQ **4.3.4**, 1 réplica, volume gp3 de 10 Gi.
Prérequis : cert-manager v1.21.3 (`infra/platform/cert-manager`), exigé par le webhook de l'opérateur.

```bash
kubectl apply -k infra/platform/cert-manager && kubectl -n cert-manager rollout status deploy --timeout=180s
kubectl apply -k infra/platform/rabbitmq                       # opérateur (relancer la commande si les Certificate ne passent pas du premier coup)
kubectl apply -f infra/platform/rabbitmq/namespace.yaml -f infra/platform/rabbitmq/rabbitmq-cluster.yaml
kubectl -n rabbitmq wait --for=condition=AllReplicasReady rabbitmqcluster/rabbitmq --timeout=300s

# Topologie : exchange topic collector.events, file quorum notification.article-publie liée à article.publie
kubectl -n rabbitmq exec -i rabbitmq-server-0 -c rabbitmq -- sh -c 'cat > /var/lib/rabbitmq/definitions.json' < infra/platform/rabbitmq/definitions.json
kubectl -n rabbitmq exec rabbitmq-server-0 -c rabbitmq -- rabbitmqctl import_definitions /var/lib/rabbitmq/definitions.json
```

Identifiants : Secret `rabbitmq-default-user` (généré par l'opérateur). Raccordement interne : `rabbitmq.rabbitmq.svc:5672` (AMQP), `15672` (gestion), `15692` (métriques Prometheus).

Mesures : `run-perftest.sh <job> <arguments PerfTest>` lance un Job `pivotalrabbitmq/perf-test:2.26.0` (voir `docs/experimentation/rabbitmq.md`).

Producteur et consommateur NestJS (`@collector/contracts`, `article.publie`) : carte S3-04. Les mesures ci-dessus valident le broker, pas encore le code applicatif.

Écarts POC → cible : 1 seul réplica (cible : 3 nœuds, files quorum répliquées, une par zone), pas de TLS interne, un seul compte utilisateur par défaut (cible : un compte par service, droits limités à son exchange et à sa file).
