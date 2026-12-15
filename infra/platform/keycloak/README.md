# Keycloak (S2-03)

Opérateur Keycloak officiel **26.8.2** (CRD + opérateur, `kubectl apply -k`), 1 instance, base `keycloak` sur RDS PostgreSQL 17 (TLS imposé).

## Installation (à chaque session)

```bash
kubectl apply -k infra/platform/keycloak                       # namespace, 4 CRD, opérateur
# Secret keycloak-db depuis Secrets Manager (aucune valeur affichée)
aws secretsmanager get-secret-value --secret-id collector/dev/rds --query SecretString --output text \
  | jq -r '[.username,.password,.host,.port]|@tsv' \
  | { IFS=$'\t' read -r u p h pt; kubectl -n keycloak create secret generic keycloak-db \
      --from-literal=username="$u" --from-literal=password="$p" --from-literal=host="$h" --from-literal=port="$pt"; }
kubectl apply -f infra/platform/keycloak/create-database-job.yaml    # CREATE DATABASE keycloak (idempotent)

export ALB_DNS=$(kubectl -n demo get ing web-app -o jsonpath='{.status.loadBalancer.ingress[0].hostname}')
export RDS_HOST=$(terraform -chdir=infra/terraform/environments/dev output -raw rds_endpoint | cut -d: -f1)
export CERTIFICATE_ARN=$(terraform -chdir=infra/terraform/environments/dev output -raw certificate_arn)
envsubst < infra/platform/keycloak/keycloak.yaml | kubectl apply -f -
envsubst < infra/platform/keycloak/ingress.yaml  | kubectl apply -f -    # même groupe d'ALB « collector »
kubectl -n keycloak wait --for=condition=Ready keycloak/keycloak --timeout=420s

infra/platform/keycloak/import-realm.sh          # realm collector (KeycloakRealmImport)
infra/platform/keycloak/set-demo-secrets.sh      # mots de passe de démo + secret du client catalog-api, en Secrets
```

L'Ingress du front doit porter `alb.ingress.kubernetes.io/group.order` supérieur à celui de Keycloak (10) : sinon la règle `/*` du front capte `/auth`.

## Lire un mot de passe sans l'afficher

```bash
# copie dans le presse-papiers Windows (WSL), rien à l'écran : rôle = seller | buyer | admin
kubectl -n keycloak get secret keycloak-demo-users -o jsonpath='{.data.seller}' | base64 -d | clip.exe
# administrateur initial de Keycloak (console /auth/admin, realm master)
kubectl -n keycloak get secret keycloak-initial-admin -o jsonpath='{.data.password}' | base64 -d | clip.exe
```

Utilisateurs de démo : `demo-seller`, `demo-buyer`, `demo-admin` (realm `collector`).

## Test du jeton

```bash
D=$ALB_DNS
echo | openssl s_client -connect $D:443 -servername $D 2>/dev/null | openssl x509 > /tmp/alb-cert.pem
KEYCLOAK_URL=https://$D/auth NODE_EXTRA_CA_CERTS=/tmp/alb-cert.pem \
CLIENT_SECRET=$(kubectl -n keycloak get secret catalog-api-client -o jsonpath='{.data.client-secret}' | base64 -d) \
node docs/experimentation/keycloak-token.mjs
```

Écarts POC → cible : H2 : RDS partagé avec le catalogue (base séparée, même instance), 1 seule instance Keycloak, certificat auto-signé, compte administrateur initial temporaire. Cible : base dédiée, 2 instances ou plus, certificat de confiance, administrateur nominatif avec MFA.
