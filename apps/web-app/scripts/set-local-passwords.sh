#!/usr/bin/env bash
# Définit le mot de passe des trois comptes de démonstration dans le Keycloak LOCAL (docker compose).
# Le mot de passe est saisi au clavier (ou lu dans DEMO_PASSWORD) ; aucun fichier n'est écrit
# (kcadm --no-config ne conserve pas de session).
#   apps/web-app/scripts/set-local-passwords.sh
set -euo pipefail
cd "$(dirname "$0")/../../.."

if [[ -z "${DEMO_PASSWORD:-}" ]]; then
  read -r -s -p "Mot de passe des comptes de démonstration : " DEMO_PASSWORD
  echo
fi
if [[ -z "${DEMO_PASSWORD}" ]]; then
  echo "Mot de passe vide." >&2
  exit 1
fi
export DEMO_PASSWORD

docker compose exec -T -e DEMO_PASSWORD keycloak bash -c '
  set -euo pipefail
  for user in demo-seller demo-buyer demo-admin; do
    /opt/keycloak/bin/kcadm.sh set-password --no-config --server http://localhost:8080 --realm master \
      --user "$KC_BOOTSTRAP_ADMIN_USERNAME" --password "$KC_BOOTSTRAP_ADMIN_PASSWORD" \
      -r collector --username "$user" --new-password "$DEMO_PASSWORD"
    echo "Mot de passe défini : $user"
  done
'
