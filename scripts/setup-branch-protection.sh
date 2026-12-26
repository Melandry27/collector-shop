#!/usr/bin/env bash
# Protège la branche main : PR obligatoire, CI verte requise, historique linéaire.
# Prérequis : gh auth login. Sur un dépôt privé, nécessite GitHub Pro (inclus dans le GitHub Student Developer Pack).
# Usage : ./scripts/setup-branch-protection.sh <owner>/<repo>
# À relancer après chaque ajout de job requis (S2-08 : sonarcloud, images, trivy-config,
# terraform, commitlint, CodeQL). Créer le secret SONAR_TOKEN avant : sinon toutes les PR
# restent bloquées par le job sonarcloud.
set -euo pipefail
REPO="${1:?Usage: $0 <owner>/<repo>}"

gh api -X PUT "repos/${REPO}/branches/main/protection" \
  -H "Accept: application/vnd.github+json" \
  --input - <<JSON
{
  "required_status_checks": {
    "strict": true,
    "contexts": [
      "commitlint",
      "secrets-scan",
      "lint-test-build",
      "integration-tests",
      "sonarcloud",
      "images (web-app)",
      "images (catalog-service)",
      "images (notification-service)",
      "trivy-config",
      "terraform",
      "helm",
      "CodeQL"
    ]
  },
  "enforce_admins": false,
  "required_pull_request_reviews": {
    "required_approving_review_count": 0
  },
  "restrictions": null,
  "required_linear_history": true,
  "allow_force_pushes": false,
  "allow_deletions": false
}
JSON
echo "Protection de main appliquée sur ${REPO}."
