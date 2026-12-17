#!/usr/bin/env bash
# Lance un Job Kubernetes PerfTest (pivotalrabbitmq/perf-test:2.26.0) contre le RabbitMQ du POC et affiche la fin de son journal.
#   ./run-perftest.sh <nom-du-job> <arguments PerfTest...>
# Identifiants lus dans le Secret rabbitmq-default-user (références Kubernetes, jamais affichés).
# Messages persistants (--flag persistent), confirmations côté éditeur (--confirm), acquittement manuel côté consommateur
# (comportement par défaut de PerfTest sans --autoack), file et exchange pré-déclarés (definitions.json).
set -euo pipefail
name="$1"; shift
args=$(jq -nc --args '$ARGS.positional' -- "$@")
kubectl -n rabbitmq delete job "$name" --ignore-not-found >/dev/null
jq -n --arg name "$name" --argjson args "$args" '{
  apiVersion:"batch/v1", kind:"Job", metadata:{name:$name, namespace:"rabbitmq"},
  spec:{backoffLimit:0, ttlSecondsAfterFinished:3600, template:{spec:{restartPolicy:"Never",
    securityContext:{seccompProfile:{type:"RuntimeDefault"}},
    containers:[{name:"perf-test", image:"pivotalrabbitmq/perf-test:2.26.0",
      env:[
        {name:"RABBITMQ_USER", valueFrom:{secretKeyRef:{name:"rabbitmq-default-user", key:"username"}}},
        {name:"RABBITMQ_PASS", valueFrom:{secretKeyRef:{name:"rabbitmq-default-user", key:"password"}}}],
      args: (["--uri","amqp://$(RABBITMQ_USER):$(RABBITMQ_PASS)@rabbitmq.rabbitmq.svc:5672"] + $args),
      securityContext:{allowPrivilegeEscalation:false, capabilities:{drop:["ALL"]}},
      resources:{requests:{cpu:"100m", memory:"256Mi"}, limits:{memory:"512Mi"}}}]}}}}' | kubectl apply -f - >/dev/null
kubectl -n rabbitmq wait --for=condition=complete "job/$name" --timeout=300s >/dev/null || { kubectl -n rabbitmq logs "job/$name" --tail=30 | sed 's#amqp://[^ ]*#amqp://***#'; exit 1; }
kubectl -n rabbitmq logs "job/$name" | tail -n "${TAIL:-12}" | sed 's#amqp://[^ ]*#amqp://***#'
