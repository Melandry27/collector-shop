#!/usr/bin/env bash
# Vérifie l'application déployée, par l'ALB et en HTTPS (étape 15 de docs/process/ci-cd.md).
#
#   ./scripts/smoke-test.sh https://<dns de l'ALB> [SHA attendu]
#
# CA_FILE : certificat accepté (auto-signé du POC, lu dans ACM par le workflow CD). Avec CA_FILE,
# curl vérifie que l'ALB présente bien ce certificat ; sans CA_FILE, la vérification est désactivée.
set -euo pipefail

BASE_URL="${1:?Usage : $0 <URL> [SHA attendu]}"
BASE_URL="${BASE_URL%/}"
VERSION="${2:-}"
ATTEMPTS="${ATTEMPTS:-18}" # l'ALB met jusqu'à 2 minutes à appliquer de nouvelles règles
PAUSE="${PAUSE:-10}"

CURL=(curl -sS -m 10)
if [[ -n "${CA_FILE:-}" ]]; then
  CURL+=(--cacert "${CA_FILE}")
else
  CURL+=(-k)
fi

body="$(mktemp)"
trap 'rm -f "${body}"' EXIT
failures=0

# check <libellé> <code attendu> <chemin> [texte attendu dans la réponse]
check() {
  local label="$1" expected="$2" path="$3" text="${4:-}" code="" try
  for ((try = 1; try <= ATTEMPTS; try++)); do
    code="$("${CURL[@]}" -o "${body}" -w '%{http_code}' "${BASE_URL}${path}" 2>/dev/null || true)"
    if [[ "${code}" == "${expected}" ]] && { [[ -z "${text}" ]] || grep -qF -- "${text}" "${body}"; }; then
      printf 'OK    %-46s %s\n' "${label}" "${code}"
      return
    fi
    if ((try < ATTEMPTS)); then sleep "${PAUSE}"; fi
  done
  printf 'ÉCHEC %-46s reçu %s, attendu %s%s\n' "${label}" "${code:-aucune réponse}" "${expected}" "${text:+ avec « ${text} »}"
  failures=$((failures + 1))
}

check "Front" 200 / '<div id="root">'
check "Keycloak (découverte OIDC)" 200 /auth/realms/collector/.well-known/openid-configuration "${BASE_URL}/auth/realms/collector"
check "catalog-service, version déployée" 200 /api/catalog "${VERSION}"
check "notification-service, version déployée" 200 /api/notifications "${VERSION}"
check "Catalogue public (base de données)" 200 "/api/catalog/articles?pageSize=1" '"items"'
check "Catégories" 200 /api/catalog/categories '"cartes"'
check "Mes articles sans jeton : refusé" 401 /api/catalog/me/articles
check "Notifications sans jeton : refusé" 401 /api/notifications/me/notifications

redirect="$(curl -sS -m 10 -o /dev/null -w '%{http_code} %{redirect_url}' "${BASE_URL/https:/http:}/" 2>/dev/null || true)"
if [[ "${redirect}" == "301 https://"* ]]; then
  printf 'OK    %-46s 301\n' "HTTP redirigé vers HTTPS"
else
  printf 'ÉCHEC %-46s %s\n' "HTTP redirigé vers HTTPS" "${redirect}"
  failures=$((failures + 1))
fi

if ((failures > 0)); then
  echo "${failures} vérification(s) en échec."
  exit 1
fi
echo "Application opérationnelle : ${BASE_URL}"
