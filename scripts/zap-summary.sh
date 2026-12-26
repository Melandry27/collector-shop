#!/usr/bin/env bash
# Tableau Markdown des alertes d'un rapport ZAP (traditional-json), de la plus grave à la moins grave.
#   ./scripts/zap-summary.sh zap-report.json
set -euo pipefail
jq -r '
  def level: {"3": "Élevé", "2": "Moyen", "1": "Faible", "0": "Information"}[.riskcode];
  [.site[].alerts[]] | group_by(.pluginid + .alertRef) | map(.[0] + {count: (map(.count | tonumber) | add)})
  | sort_by(-(.riskcode | tonumber), .name) as $alerts
  | "### OWASP ZAP : \([$alerts[] | select(.riskcode == "3")] | length) alerte(s) de niveau élevé, \([$alerts[] | select(.riskcode == "2")] | length) moyen, \([$alerts[] | select(.riskcode == "1")] | length) faible",
    "", "| Niveau | Alerte | Occurrences | CWE | Exemple |", "|---|---|---|---|---|",
    ($alerts[] | "| \(level) | \(.name) | \(.count) | \(.cweid) | `\(.instances[0].method) \(.instances[0].uri | sub("https?://[^/]+"; "") | .[0:80])` |")' "${1:?Usage : $0 <rapport JSON>}"
