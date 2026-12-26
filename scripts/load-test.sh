#!/usr/bin/env bash
# Test de charge et de disponibilité sur EKS (S4-01), pendant une session du lab.
#
#   ./scripts/load-test.sh [dossier de résultats]
#
# 1. publish-article.js : publications authentifiées, qui remplissent le catalogue.
# 2. catalog-read.js : montée en charge par paliers ; le HPA doit ajouter des pods.
#    Au milieu du plateau, un pod de catalog-service est supprimé : le service doit continuer.
# En parallèle, l'état du HPA et des pods est relevé toutes les 10 s (scaling.csv).
#
# Réglages : PEAK_RPS (60), HOLD (180, en secondes), VUS (5), KILL_POD (true).
# Prérequis : kubectl sur le cluster, k6, jq. Le mot de passe du vendeur est lu dans le cluster, jamais affiché.
set -euo pipefail

RESULTS_DIR="${1:-load-results}"
PEAK_RPS="${PEAK_RPS:-60}"
HOLD="${HOLD:-180}"
KILL_POD="${KILL_POD:-true}"
NAMESPACE="collector"

[[ "${HOLD}" =~ ^[0-9]+$ && "${PEAK_RPS}" =~ ^[0-9]+$ ]] || {
  echo "ERREUR : HOLD et PEAK_RPS sont des nombres entiers." >&2
  exit 2
}
cd "$(dirname "${BASH_SOURCE[0]}")/.."
for tool in kubectl k6 jq; do
  command -v "${tool}" >/dev/null || {
    echo "ERREUR : ${tool} introuvable dans le PATH." >&2
    exit 1
  }
done
mkdir -p "${RESULTS_DIR}"

BASE_URL="https://$(kubectl -n "${NAMESPACE}" get ingress entry -o jsonpath='{.status.loadBalancer.ingress[0].hostname}')"
SELLER_PASSWORD="$(kubectl -n keycloak get secret keycloak-demo-users -o jsonpath='{.data.seller}' | base64 -d)"
if [[ -n "${GITHUB_ACTIONS:-}" ]]; then echo "::add-mask::${SELLER_PASSWORD}"; fi
export BASE_URL SELLER_PASSWORD RESULTS_DIR INSECURE_TLS=true K6_NO_USAGE_REPORT=true

# Relevé horodaté : pods demandés et prêts, CPU suivi par le HPA.
sample_scaling() {
  echo "heure,composant,cpu_pourcent,pods_demandes,pods_prets"
  while true; do
    kubectl -n "${NAMESPACE}" get hpa,deployment -o json 2>/dev/null |
      jq -r --arg time "$(date +%H:%M:%S)" '
        (.items | map(select(.kind == "Deployment") | {key: .metadata.name, value: (.status.readyReplicas // 0)}) | from_entries) as $ready
        | .items[] | select(.kind == "HorizontalPodAutoscaler")
        | [$time, .metadata.name, (.status.currentMetrics[0].resource.current.averageUtilization // ""),
           .status.desiredReplicas, $ready[.metadata.name]] | @csv' | tr -d '"' || true
    sleep 10
  done
}
sample_scaling >"${RESULTS_DIR}/scaling.csv" &
sampler=$!
killer=""
trap 'kill ${sampler} ${killer} 2>/dev/null || true' EXIT

status=0
echo "==> Publications authentifiées"
k6 run --quiet tests/load/publish-article.js || status=1

if [[ "${KILL_POD}" == true ]]; then
  (
    # Paliers de catalog-read.js : 60 s + 60 s de montée, puis le plateau.
    sleep $((120 + HOLD / 2))
    pod="$(kubectl -n "${NAMESPACE}" get pods -l app.kubernetes.io/name=catalog-service \
      --field-selector=status.phase=Running -o jsonpath='{.items[0].metadata.name}')"
    echo "$(date +%H:%M:%S) suppression du pod ${pod}" | tee "${RESULTS_DIR}/pod-kill.txt"
    kubectl -n "${NAMESPACE}" delete pod "${pod}" --wait=false
  ) &
  killer=$!
fi
echo "==> Lecture du catalogue, jusqu'à ${PEAK_RPS} req/s"
PEAK_RPS="${PEAK_RPS}" HOLD="${HOLD}s" k6 run --quiet tests/load/catalog-read.js || status=1

{
  cat "${RESULTS_DIR}"/k6-*.md
  echo "### Montée en charge de catalog-service"
  echo
  echo "| Mesure | Valeur |"
  echo "|---|---|"
  awk -F, '$2 == "catalog-service" { if ($4 > d) d = $4; if ($5 > r) r = $5; if ($3 + 0 > c) c = $3 + 0; if (min == "" || $5 < min) min = $5 }
    END { printf "| Pods prêts, minimum / maximum | %s / %s |\n| Pods demandés par le HPA, maximum | %s |\n| CPU maximal, en %% de la demande | %s %% |\n", min, r, d, c }' \
    "${RESULTS_DIR}/scaling.csv"
  if [[ -f "${RESULTS_DIR}/pod-kill.txt" ]]; then echo "| Test de disponibilité | $(cat "${RESULTS_DIR}/pod-kill.txt") |"; fi
} >"${RESULTS_DIR}/rapport.md"

echo "Rapport : ${RESULTS_DIR}/rapport.md"
exit "${status}"
