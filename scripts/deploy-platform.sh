#!/usr/bin/env bash
# Installe la plateforme du POC sur un cluster EKS neuf (S3-07), après terraform apply
# et ./scripts/session-start.sh. Idempotent : peut être relancé après une erreur.
#
#   ./scripts/deploy-platform.sh
#
# Étapes : AWS Load Balancer Controller, ALB partagé, External Secrets et bases, Keycloak et
# son realm (avant le reste : son import demande le plus de mémoire), RabbitMQ, Prometheus et Grafana.
# Aucun mot de passe n'est affiché. Crée un ALB et un volume EBS (payants) :
# ./scripts/session-end.sh les supprime avant terraform destroy.
set -euo pipefail

REGION="us-east-1"
CLUSTER_NAME="collector-dev"
RDS_SECRET="collector/dev/rds"
KEYCLOAK_PASSWORDS_SECRET="keycloak-demo-users"

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT_DIR}"
PLATFORM="infra/platform"
DEV_DIR="infra/terraform/environments/dev"

step() { printf '\n==> [%s] %s\n' "$(date +%H:%M:%S)" "$*"; }
fail() {
  printf 'ERREUR : %s\n' "$*" >&2
  exit 1
}

# Relance une commande tant qu'elle échoue : retry <essais> <pause en s> <commande...>
retry() {
  local attempts="$1" pause="$2" try
  shift 2
  for ((try = 1; try <= attempts; try++)); do
    if "$@"; then return 0; fi
    if ((try < attempts)); then sleep "${pause}"; fi
  done
  return 1
}

for tool in aws kubectl helm terraform jq envsubst openssl curl; do
  command -v "${tool}" >/dev/null || fail "${tool} introuvable dans le PATH."
done

context="$(kubectl config current-context)"
[[ "${context}" == *":cluster/${CLUSTER_NAME}" ]] ||
  fail "contexte kubectl inattendu (${context}) : lancer ./scripts/session-start.sh."

tf_output() { terraform -chdir="${DEV_DIR}" output -raw "$1"; }
CERTIFICATE_ARN="$(tf_output certificate_arn)"
RDS_HOST="$(tf_output rds_endpoint | cut -d: -f1)"
VPC_ID="$(tf_output vpc_id)"
export CERTIFICATE_ARN RDS_HOST

step "Dépôts Helm"
helm repo add eks https://aws.github.io/eks-charts --force-update >/dev/null
helm repo add external-secrets https://charts.external-secrets.io --force-update >/dev/null
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts --force-update >/dev/null

step "AWS Load Balancer Controller"
helm upgrade --install aws-load-balancer-controller eks/aws-load-balancer-controller \
  --version 3.8.0 -n kube-system -f "${PLATFORM}/aws-load-balancer-controller/values.yaml" \
  --set clusterName="${CLUSTER_NAME}" --set region="${REGION}" --set vpcId="${VPC_ID}" \
  --wait --timeout 5m

step "Namespace collector et ALB partagé"
kubectl apply -f "${PLATFORM}/collector/namespace.yaml"
# Quelques essais : le webhook du contrôleur peut mettre quelques secondes à répondre.
# shellcheck disable=SC2016 # noms de variables attendus par envsubst
apply_entry_ingress() { envsubst '${CERTIFICATE_ARN}' <"${PLATFORM}/collector/entry-ingress.yaml" | kubectl apply -f -; }
retry 6 10 apply_entry_ingress
read_alb_dns() {
  ALB_DNS="$(kubectl -n collector get ingress entry -o jsonpath='{.status.loadBalancer.ingress[0].hostname}')"
  [[ -n "${ALB_DNS}" ]]
}
retry 30 5 read_alb_dns || fail "l'ALB n'a pas de nom DNS : kubectl -n collector describe ingress entry"
export ALB_DNS
echo "https://${ALB_DNS}"

step "External Secrets Operator et bases de données"
helm upgrade --install external-secrets external-secrets/external-secrets \
  --version 2.15.0 -n external-secrets --create-namespace \
  -f "${PLATFORM}/external-secrets/values.yaml" --wait --timeout 5m
kubectl apply -f "${PLATFORM}/collector/external-secret-rds.yaml"
kubectl -n collector wait --for=condition=Ready externalsecret/rds --timeout=120s
kubectl -n collector delete job create-databases --ignore-not-found
kubectl apply -f "${PLATFORM}/collector/create-databases-job.yaml"
kubectl -n collector wait --for=condition=complete job/create-databases --timeout=180s

step "Keycloak"
retry 3 10 kubectl apply -k "${PLATFORM}/keycloak"
aws secretsmanager get-secret-value --region "${REGION}" --secret-id "${RDS_SECRET}" --query SecretString --output text |
  jq '{apiVersion: "v1", kind: "Secret", type: "Opaque", metadata: {name: "keycloak-db", namespace: "keycloak"},
       stringData: {username, password, host, port: (.port | tostring)}}' |
  kubectl apply -f -
kubectl -n keycloak delete job keycloak-create-db --ignore-not-found
kubectl apply -f "${PLATFORM}/keycloak/create-database-job.yaml"
kubectl -n keycloak wait --for=condition=complete job/keycloak-create-db --timeout=180s
# shellcheck disable=SC2016
envsubst '${ALB_DNS} ${RDS_HOST}' <"${PLATFORM}/keycloak/keycloak.yaml" | kubectl apply -f -
# shellcheck disable=SC2016
envsubst '${CERTIFICATE_ARN}' <"${PLATFORM}/keycloak/ingress.yaml" | kubectl apply -f -
kubectl -n keycloak wait --for=condition=Ready keycloak/keycloak --timeout=480s

if kubectl -n keycloak get secret "${KEYCLOAK_PASSWORDS_SECRET}" >/dev/null 2>&1; then
  echo "Realm et comptes de démonstration déjà en place."
else
  "${PLATFORM}/keycloak/import-realm.sh"
  # L'ALB met environ 2 minutes à router vers Keycloak après sa création.
  keycloak_reachable() { curl -skf -m 10 -o /dev/null "https://${ALB_DNS}/auth/realms/collector"; }
  retry 40 10 keycloak_reachable || fail "Keycloak injoignable par l'ALB : kubectl -n keycloak describe ingress keycloak"
  "${PLATFORM}/keycloak/set-demo-secrets.sh"
fi

step "cert-manager et RabbitMQ"
kubectl apply -k "${PLATFORM}/cert-manager"
kubectl -n cert-manager wait --for=condition=Available deployment --all --timeout=240s
apply_rabbitmq_operator() { kubectl apply -k "${PLATFORM}/rabbitmq"; }
retry 6 10 apply_rabbitmq_operator # le webhook de cert-manager répond quelques secondes après « Available »
kubectl -n rabbitmq-system wait --for=condition=Available deployment --all --timeout=180s
apply_rabbitmq_cluster() {
  kubectl apply -f "${PLATFORM}/rabbitmq/namespace.yaml" -f "${PLATFORM}/rabbitmq/rabbitmq-cluster.yaml"
}
retry 6 10 apply_rabbitmq_cluster
kubectl -n rabbitmq wait --for=condition=AllReplicasReady rabbitmqcluster/rabbitmq --timeout=420s
# URL AMQP complète générée par l'opérateur, copiée dans le namespace des services sans être affichée.
kubectl -n rabbitmq get secret rabbitmq-default-user -o json |
  jq '{apiVersion: "v1", kind: "Secret", type: "Opaque", metadata: {name: "rabbitmq", namespace: "collector"},
       data: {RABBITMQ_URL: (.data.connection_string // error("connection_string absent du Secret rabbitmq-default-user"))}}' |
  kubectl apply -f -

step "Prometheus et Grafana"
kubectl create namespace monitoring --dry-run=client -o yaml | kubectl apply -f -
if ! kubectl -n monitoring get secret grafana-admin >/dev/null 2>&1; then
  kubectl -n monitoring create secret generic grafana-admin --from-literal=admin-user=admin \
    --from-literal=admin-password="$(openssl rand -hex 16)"
fi
helm upgrade --install monitoring prometheus-community/kube-prometheus-stack --version 96.2.2 \
  -n monitoring -f "${PLATFORM}/monitoring/values.yaml" --wait --timeout 8m
kubectl apply -k "${PLATFORM}/monitoring/dashboards"
kubectl apply -f "${PLATFORM}/monitoring/servicemonitor-rabbitmq.yaml"

step "Plateforme prête"
kubectl top nodes 2>/dev/null || true
echo "Étape suivante : gh workflow run cd.yml --ref main   (ou ./scripts/deploy-apps.sh <SHA de main>)"
