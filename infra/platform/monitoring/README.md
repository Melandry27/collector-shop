# Monitoring (S2-05)

kube-prometheus-stack **96.2.2** (Prometheus Operator v0.95.2, Grafana 13.4.0), namespace `monitoring`. Alertmanager désactivé, rétention 24 h, sans volume (POC).

```bash
kubectl create namespace monitoring
# Mot de passe Grafana généré hors dépôt, jamais affiché
kubectl -n monitoring create secret generic grafana-admin --from-literal=admin-user=admin \
  --from-literal=admin-password="$(openssl rand -base64 24 | tr -d '/+=' | head -c 24)"
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts && helm repo update
helm upgrade --install monitoring prometheus-community/kube-prometheus-stack --version 96.2.2 \
  -n monitoring -f infra/platform/monitoring/values.yaml --wait --timeout 8m

# ServiceMonitor de RabbitMQ ; ceux des services sont créés par leur chart Helm (infra/helm)
kubectl apply -f infra/platform/monitoring/servicemonitor-rabbitmq.yaml
kubectl apply -k infra/platform/monitoring/dashboards          # dashboards « vue d'ensemble » et « disponibilité et montée en charge »

kubectl -n monitoring port-forward svc/monitoring-grafana 3000:80    # http://localhost:3000
```

Lire le mot de passe sans l'afficher (WSL) :

```bash
kubectl -n monitoring get secret grafana-admin -o jsonpath='{.data.admin-password}' | base64 -d | clip.exe
```

Utilisateur : `admin`. Cibles Prometheus : `kubectl get --raw '/api/v1/namespaces/monitoring/services/monitoring-prometheus:http-web/proxy/api/v1/targets?state=active'`.

Keycloak n'est pas scrapé : ses métriques demandent `metrics-enabled=true` (port de gestion 9000) et une ouverture de la NetworkPolicy créée par l'opérateur, ce qui redémarrerait Keycloak ; reporté (voir `docs/experimentation/monitoring.md`).

Écarts POC → cible : pas de volume ni de rétention longue, pas d'Alertmanager ni d'alertes, accès à Grafana par `port-forward` (cible : Ingress protégé par l'authentification Keycloak), pas de tracing.
