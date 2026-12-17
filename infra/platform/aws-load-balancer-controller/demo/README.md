# Démonstration ALB + HTTPS (S2-02)

```bash
export WEB_APP_IMAGE="$(terraform -chdir=infra/terraform/bootstrap output -json ecr_repository_urls | jq -r '."web-app"'):<SHA du commit de main>"
export CERTIFICATE_ARN="$(terraform -chdir=infra/terraform/environments/dev output -raw certificate_arn)"
kubectl apply -f namespace.yaml
envsubst < web-app.yaml | kubectl apply -f -
envsubst < ingress.yaml | kubectl apply -f -     # crée l'ALB (ressource payante hors Terraform)
```

L'ALB est supprimé par `scripts/session-end.sh` (suppression des Ingress) avant `terraform destroy`.
