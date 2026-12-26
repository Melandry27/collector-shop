#!/usr/bin/env bash
# Déploie les 3 composants avec Helm, depuis les images poussées dans ECR (S3-07).
# Utilisé par le workflow CD et utilisable à la main pendant une session :
#
#   ./scripts/deploy-apps.sh <SHA du commit de main>
#
# Chaque release est atomique : si les pods ne deviennent pas prêts, Helm revient à la version précédente.
# Prérequis : ./scripts/deploy-platform.sh.
set -euo pipefail

VERSION="${1:?Usage : $0 <SHA du commit de main>}"
REGION="us-east-1"
NAMESPACE="collector"

cd "$(dirname "${BASH_SOURCE[0]}")/.."

fail() {
  printf 'ERREUR : %s\n' "$*" >&2
  exit 1
}

account_id="$(aws sts get-caller-identity --query Account --output text)"
registry="${account_id}.dkr.ecr.${REGION}.amazonaws.com"

# Source unique : l'Ingress d'entrée porte le nom DNS et le certificat de la session.
entry="$(kubectl -n "${NAMESPACE}" get ingress entry -o json)" ||
  fail "plateforme absente : lancer d'abord ./scripts/deploy-platform.sh."
alb_dns="$(jq -r '.status.loadBalancer.ingress[0].hostname // empty' <<<"${entry}")"
certificate_arn="$(jq -r '.metadata.annotations["alb.ingress.kubernetes.io/certificate-arn"] // empty' <<<"${entry}")"
[[ -n "${alb_dns}" && -n "${certificate_arn}" ]] || fail "nom DNS ou certificat absent de l'Ingress « entry »."

deploy() {
  local component="$1"
  shift
  printf '\n==> %s:%s\n' "${component}" "${VERSION}"
  helm upgrade --install "${component}" infra/helm/charts/collector-service \
    -n "${NAMESPACE}" -f "infra/helm/values/${component}.yaml" \
    --set-string image.registry="${registry}" \
    --set-string image.tag="${VERSION}" \
    --set-string ingress.certificateArn="${certificate_arn}" \
    "$@" --atomic --timeout 6m
}

issuer="https://${alb_dns}/auth/realms/collector"
deploy catalog-service \
  --set-string env.OIDC_ISSUER="${issuer}" \
  --set-string env.S3_BUCKET_PHOTOS="collector-photos-${account_id}"
deploy notification-service --set-string env.OIDC_ISSUER="${issuer}"
# Seule origine externe autorisée par la Content-Security-Policy : le bucket des photos de ce compte.
deploy web-app --set-string env.PHOTO_ORIGIN="https://collector-photos-${account_id}.s3.${REGION}.amazonaws.com"

kubectl -n "${NAMESPACE}" get deployments,pods -o wide
echo "Application : https://${alb_dns}"
if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
  echo "url=https://${alb_dns}" >>"${GITHUB_OUTPUT}"
fi
