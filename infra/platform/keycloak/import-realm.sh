#!/usr/bin/env bash
# Importe le realm « collector » via une ressource KeycloakRealmImport générée depuis realm/collector-realm.json.
# Variable : ALB_DNS (défaut : DNS de l'Ingress de démonstration). Aucun secret : ceux-ci sont générés par Keycloak ou par set-demo-secrets.sh.
set -euo pipefail
cd "$(dirname "$0")"
export ALB_DNS="${ALB_DNS:-$(kubectl -n demo get ing web-app -o jsonpath='{.status.loadBalancer.ingress[0].hostname}')}"
kubectl -n keycloak delete keycloakrealmimport collector --ignore-not-found >/dev/null
envsubst '${ALB_DNS}' < realm/collector-realm.json \
  | jq '{apiVersion:"k8s.keycloak.org/v2beta1",kind:"KeycloakRealmImport",metadata:{name:"collector",namespace:"keycloak"},spec:{keycloakCRName:"keycloak",realm:.}}' \
  | kubectl apply -f -
kubectl -n keycloak wait --for=condition=Done keycloakrealmimport/collector --timeout=300s
kubectl -n keycloak get keycloakrealmimport collector
