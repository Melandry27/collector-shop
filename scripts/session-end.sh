#!/usr/bin/env bash
# Fin de session AWS Academy Learner Lab (ADR-0004).
#
# Les contrôleurs du cluster créent des ressources AWS hors Terraform :
#   - un ALB par groupe d'Ingress (AWS Load Balancer Controller) ;
#   - un équilibreur par Service de type LoadBalancer ;
#   - un volume EBS par PVC (pilote EBS CSI).
# Si elles existent encore au moment de « terraform destroy », la suppression du
# VPC échoue et ces ressources continuent de consommer le budget du lab.
#
# Ce script supprime ces objets Kubernetes, attend la disparition des ressources
# AWS correspondantes, puis AFFICHE la commande terraform destroy sans la lancer.
#
# Usage : ./scripts/session-end.sh [--yes]   (--yes : pas de confirmation)
set -euo pipefail

REGION="us-east-1" # fixe : même région que Terraform (ADR-0004)
CLUSTER_NAME="collector-dev"
TIMEOUT_SECONDS=600

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEV_DIR="infra/terraform/environments/dev"

assume_yes=false
for arg in "$@"; do
  case "${arg}" in
    --yes) assume_yes=true ;;
    -h | --help)
      sed -n '2,14p' "$0"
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

for tool in aws kubectl; do
  command -v "${tool}" >/dev/null || fail "${tool} introuvable dans le PATH."
done

aws sts get-caller-identity >/dev/null 2>&1 ||
  fail "identifiants AWS expirés : redémarrer le lab et mettre à jour ~/.aws/credentials avant de nettoyer."

step "Cluster ${CLUSTER_NAME}"
if ! aws eks describe-cluster --region "${REGION}" --name "${CLUSTER_NAME}" >/dev/null 2>&1; then
  echo "Le cluster n'existe pas : rien à nettoyer côté Kubernetes."
else
  aws eks update-kubeconfig --region "${REGION}" --name "${CLUSTER_NAME}" >/dev/null
  context="$(kubectl config current-context)"
  [[ "${context}" == *":cluster/${CLUSTER_NAME}" ]] ||
    fail "contexte kubectl inattendu (${context}) : arrêt par sécurité."

  echo "Objets qui créent des ressources AWS :"
  kubectl get ingress --all-namespaces 2>/dev/null || true
  kubectl get services --all-namespaces --field-selector spec.type=LoadBalancer 2>/dev/null || true
  kubectl get pvc --all-namespaces 2>/dev/null || true

  if [[ "${assume_yes}" != true ]]; then
    read -r -p "Supprimer ces Ingress, Services LoadBalancer et PVC ? Taper « oui » : " answer
    [[ "${answer}" == "oui" ]] || fail "annulé."
  fi

  step "Suppression des Ingress et des Services LoadBalancer"
  kubectl delete ingress --all --all-namespaces --wait=false
  kubectl get services --all-namespaces --field-selector spec.type=LoadBalancer \
    -o jsonpath='{range .items[*]}{.metadata.namespace}{" "}{.metadata.name}{"\n"}{end}' |
    while read -r namespace name; do
      if [[ -n "${name}" ]]; then
        kubectl delete service -n "${namespace}" "${name}" --wait=false
      fi
    done

  step "Suppression des PVC"
  # Une PVC montée par un pod reste « Terminating » tant que le pod existe :
  # on supprime aussi les pods qui l'utilisent. Leur contrôleur les recrée, mais
  # ils restent en attente faute de volume, ce qui libère la PVC.
  kubectl get pvc --all-namespaces \
    -o jsonpath='{range .items[*]}{.metadata.namespace}{" "}{.metadata.name}{"\n"}{end}' |
    while read -r namespace pvc; do
      if [[ -z "${pvc}" ]]; then
        continue
      fi
      kubectl delete pvc -n "${namespace}" "${pvc}" --wait=false
      kubectl get pods -n "${namespace}" \
        -o jsonpath='{range .items[*]}{.metadata.name}{" "}{.spec.volumes[*].persistentVolumeClaim.claimName}{"\n"}{end}' |
        while read -r pod claims; do
          if [[ " ${claims} " == *" ${pvc} "* ]]; then
            kubectl delete pod -n "${namespace}" "${pod}" --wait=false
          fi
        done
    done

  step "Attente de la suppression des volumes (PV) par le pilote EBS CSI"
  deadline=$((SECONDS + TIMEOUT_SECONDS))
  while [[ -n "$(kubectl get pv -o name 2>/dev/null)" ]]; do
    ((SECONDS < deadline)) || {
      kubectl get pv
      fail "des volumes persistants existent encore après ${TIMEOUT_SECONDS} s."
    }
    sleep 10
  done
  echo "Plus aucun volume persistant."
fi

step "Équilibreurs de charge créés par le cluster"
deadline=$((SECONDS + TIMEOUT_SECONDS))
while true; do
  remaining="$(aws resourcegroupstaggingapi get-resources --region "${REGION}" \
    --resource-type-filters elasticloadbalancing:loadbalancer \
    --tag-filters "Key=elbv2.k8s.aws/cluster,Values=${CLUSTER_NAME}" \
    --query 'ResourceTagMappingList[].ResourceARN' --output text)"
  [[ -z "${remaining}" || "${remaining}" == "None" ]] && break
  if ((SECONDS >= deadline)); then
    printf '%s\n' "${remaining}"
    fail "équilibreur(s) encore présent(s) : un contrôleur recrée peut-être un Ingress (désinstaller la release Helm concernée)."
  fi
  sleep 15
done
echo "Aucun équilibreur de charge restant."

step "Volumes EBS créés par le pilote CSI et restés détachés"
orphans="$(aws ec2 describe-volumes --region "${REGION}" \
  --filters "Name=tag-key,Values=ebs.csi.aws.com/cluster" "Name=status,Values=available" \
  --query 'Volumes[].VolumeId' --output text)"
if [[ -n "${orphans}" && "${orphans}" != "None" ]]; then
  echo "Volumes orphelins (non supprimés par ce script) : ${orphans}"
  echo "À supprimer après vérification : aws ec2 delete-volume --region ${REGION} --volume-id <id>"
else
  echo "Aucun volume orphelin."
fi

step "Destruction de l'environnement (à lancer par l'utilisateur)"
echo "  cd ${ROOT_DIR}"
echo "  terraform -chdir=${DEV_DIR} destroy"
echo
echo "Puis vérifier dans la console : ni cluster EKS, ni base RDS, ni ALB, ni volume EBS orphelin."
echo "Le socle (infra/terraform/bootstrap : state, ECR, photos) est conservé."
