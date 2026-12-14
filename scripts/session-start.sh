#!/usr/bin/env bash
# Début de session AWS Academy Learner Lab (ADR-0004).
#
# À lancer depuis la racine du dépôt, après avoir copié les identifiants du lab
# dans ~/.aws/credentials :
#   ./scripts/session-start.sh                  vérifications, init Terraform, kubeconfig si le cluster existe
#   ./scripts/session-start.sh --github-secrets  idem + mise à jour des 3 secrets AWS de l'environment GitHub « production »
#
# Relancer le script après « terraform apply » : il configure alors kubectl et
# applique la StorageClass gp3 par défaut.
#
# Ce script ne lance jamais terraform apply ni destroy.
set -euo pipefail

REGION="us-east-1" # fixe : même région que Terraform (ADR-0004)
PROJECT="collector"
ENVIRONMENT="dev"
CLUSTER_NAME="${PROJECT}-${ENVIRONMENT}"
GITHUB_ENVIRONMENT="production"

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEV_DIR="${ROOT_DIR}/infra/terraform/environments/dev"
STORAGECLASS="${ROOT_DIR}/infra/platform/storage/gp3-storageclass.yaml"

set_github_secrets=false
for arg in "$@"; do
  case "${arg}" in
    --github-secrets) set_github_secrets=true ;;
    -h | --help)
      sed -n '2,12p' "$0"
      exit 0
      ;;
    *)
      echo "Option inconnue : ${arg}" >&2
      exit 2
      ;;
  esac
done

step() { printf '\n==> %s\n' "$*"; }
fail() {
  printf 'ERREUR : %s\n' "$*" >&2
  exit 1
}

for tool in aws terraform; do
  command -v "${tool}" >/dev/null || fail "${tool} introuvable dans le PATH."
done

step "Identité AWS"
if ! identity="$(aws sts get-caller-identity --output json 2>&1)"; then
  printf '%s\n' "${identity}" >&2
  fail "identifiants absents ou expirés : démarrer le lab et recopier les identifiants dans ~/.aws/credentials."
fi
account_id="$(aws sts get-caller-identity --query Account --output text)"
printf '%s\n' "${identity}"

step "Rôle LabRole"
aws iam get-role --role-name LabRole --query 'Role.Arn' --output text ||
  fail "LabRole introuvable : ce compte n'est pas un Learner Lab ?"

step "Versions Kubernetes en support standard sur EKS"
aws eks describe-cluster-versions --region "${REGION}" --status STANDARD_SUPPORT \
  --query 'clusterVersions[].clusterVersion' --output text 2>/dev/null ||
  echo "(commande indisponible avec cette version de l'AWS CLI)"
echo "Version configurée : variable cluster_version de ${DEV_DIR#"${ROOT_DIR}/"}/variables.tf"

step "Initialisation Terraform (environments/dev)"
state_bucket="${PROJECT}-tfstate-${account_id}"
if aws s3api head-bucket --bucket "${state_bucket}" 2>/dev/null; then
  terraform -chdir="${DEV_DIR}" init -input=false -reconfigure \
    -backend-config="bucket=${state_bucket}"
else
  fail "bucket de state ${state_bucket} absent : créer d'abord le socle (infra/terraform/bootstrap, voir infra/terraform/README.md)."
fi

step "Secrets GitHub (environment ${GITHUB_ENVIRONMENT})"
if [[ "${set_github_secrets}" == true ]]; then
  command -v gh >/dev/null || fail "gh introuvable."
  profile="${AWS_PROFILE:-default}"
  for pair in AWS_ACCESS_KEY_ID:aws_access_key_id AWS_SECRET_ACCESS_KEY:aws_secret_access_key AWS_SESSION_TOKEN:aws_session_token; do
    secret_name="${pair%%:*}"
    config_key="${pair##*:}"
    value="$(aws configure get "${config_key}" --profile "${profile}" || true)"
    [[ -n "${value}" ]] || fail "${config_key} vide dans le profil ${profile}."
    # La valeur passe par l'entrée standard : elle n'apparaît ni dans la ligne de commande ni dans l'historique.
    printf '%s' "${value}" | gh secret set "${secret_name}" --env "${GITHUB_ENVIRONMENT}"
  done
  echo "3 secrets mis à jour."
else
  echo "À faire à chaque session : mettre à jour AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY et AWS_SESSION_TOKEN"
  echo "(relancer avec --github-secrets pour le faire avec gh)."
fi

step "Cluster ${CLUSTER_NAME}"
status="$(aws eks describe-cluster --region "${REGION}" --name "${CLUSTER_NAME}" \
  --query 'cluster.status' --output text 2>/dev/null || true)"

if [[ -z "${status}" ]]; then
  echo "Le cluster n'existe pas encore. Étapes suivantes (décision de l'utilisateur) :"
  echo "  terraform -chdir=${DEV_DIR#"${ROOT_DIR}/"} plan -out tfplan"
  echo "  time terraform -chdir=${DEV_DIR#"${ROOT_DIR}/"} apply tfplan   # noter la durée pour le protocole"
  echo "puis relancer ce script."
  exit 0
fi

if [[ "${status}" != "ACTIVE" ]]; then
  echo "Cluster dans l'état ${status} : relancer ce script quand il sera ACTIVE."
  exit 0
fi

aws eks update-kubeconfig --region "${REGION}" --name "${CLUSTER_NAME}"

if command -v kubectl >/dev/null; then
  kubectl get nodes -o wide
  kubectl apply -f "${STORAGECLASS}"
  # Retire l'annotation « par défaut » d'une éventuelle autre StorageClass (gp2).
  for sc in $(kubectl get storageclass -o name); do
    [[ "${sc}" == "storageclass.storage.k8s.io/gp3" ]] && continue
    kubectl annotate "${sc}" storageclass.kubernetes.io/is-default-class=false --overwrite >/dev/null
  done
  kubectl get storageclass
else
  echo "kubectl introuvable : appliquer ${STORAGECLASS#"${ROOT_DIR}/"} à la main."
fi

echo
echo "Session prête. En fin de session : ./scripts/session-end.sh"
