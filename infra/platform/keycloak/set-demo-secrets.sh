#!/usr/bin/env bash
# Après l'import : génère un mot de passe aléatoire pour chacun des 3 utilisateurs de démo et lit le secret du client
# catalog-api (généré par Keycloak). Tout est rangé dans des Secrets Kubernetes (namespace keycloak) ; rien n'est affiché.
#   keycloak-demo-users : clés seller, buyer, admin       catalog-api-client : clé client-secret
# Lecture sans affichage dans le terminal : voir README.md (commande à copier dans le presse-papiers ou dans une variable).
set -euo pipefail
ALB_DNS="${ALB_DNS:-$(kubectl -n demo get ing web-app -o jsonpath='{.status.loadBalancer.ingress[0].hostname}')}"
BASE="https://${ALB_DNS}/auth"
CURL=(curl -sk --fail-with-body -m 20)   # certificat auto-signé du POC
read_secret() { kubectl -n keycloak get secret keycloak-initial-admin -o jsonpath="{.data.$1}" | base64 -d; }
TOKEN=$("${CURL[@]}" "$BASE/realms/master/protocol/openid-connect/token" \
  --data-urlencode grant_type=password --data-urlencode client_id=admin-cli \
  --data-urlencode "username=$(read_secret username)" --data-urlencode "password=$(read_secret password)" | jq -r .access_token)
api() { "${CURL[@]}" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' "$@"; }

declare -A PASSWORDS
for role in seller buyer admin; do
  PASSWORDS[$role]=$(openssl rand -base64 18 | tr -d '/+=' | head -c 20)
  uid=$(api "$BASE/admin/realms/collector/users?username=demo-$role&exact=true" | jq -r '.[0].id')
  api -X PUT "$BASE/admin/realms/collector/users/$uid/reset-password" \
    -d "$(jq -n --arg p "${PASSWORDS[$role]}" '{type:"password",value:$p,temporary:false}')" >/dev/null
done
cid=$(api "$BASE/admin/realms/collector/clients?clientId=catalog-api" | jq -r '.[0].id')
CLIENT_SECRET=$(api "$BASE/admin/realms/collector/clients/$cid/client-secret" | jq -r .value)

kubectl -n keycloak create secret generic keycloak-demo-users --dry-run=client -o yaml \
  --from-literal=seller="${PASSWORDS[seller]}" --from-literal=buyer="${PASSWORDS[buyer]}" --from-literal=admin="${PASSWORDS[admin]}" | kubectl apply -f - >/dev/null
kubectl -n keycloak create secret generic catalog-api-client --dry-run=client -o yaml \
  --from-literal=client-secret="$CLIENT_SECRET" | kubectl apply -f - >/dev/null
echo "Secrets créés : keycloak-demo-users (seller, buyer, admin) et catalog-api-client (client-secret)."
