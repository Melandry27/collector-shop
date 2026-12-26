# Analyse dynamique OWASP ZAP

Carte S4-02 · Critères C4 et C8. Plan : `zap.yaml` (framework d'automatisation de ZAP). Lancé par le job `zap` de `cd.yml` après chaque déploiement.

Analyse **passive** : ZAP explore le front et les routes des deux contrats OpenAPI, puis examine les réponses. Il n'attaque pas l'application. Une alerte de niveau élevé fait échouer le job (indicateur IQ3) ; une alerte moyenne est signalée.

## Première analyse (26/12/2026)

Sur la pile complète en local (ZAP 2.17.1 ; Keycloak, PostgreSQL, RabbitMQ, S3 simulé, nginx avec la configuration de l'image), avant et après correction :

| Niveau | Avant | Après | Alerte | Traitement |
|---|---|---|---|---|
| Élevé | 0 | 0 | | |
| Moyen | 1 | 0 | Content Security Policy absente (CWE-693) | CSP limitée à l'application et au bucket des photos |
| Faible | 2 | 1 | X-Content-Type-Options absent des API (CWE-693) | En-têtes de sécurité communs dans `nest-common` |
| | | | Strict-Transport-Security absent (CWE-319) | **Accepté dans le POC** : ignoré par les navigateurs avec un certificat auto-signé. À activer avec le nom de domaine |

Les réponses authentifiées portent aussi `Cache-Control: no-store`. L'analyse de l'application déployée sur EKS reste à faire : elle couvrira en plus l'ALB et sa configuration TLS.

## Lancer l'analyse à la main

```bash
mkdir -p zap-results && chmod 777 zap-results
docker run --rm -e ZAP_TARGET=https://<ALB> -e ZAP_REPORT_DIR=/zap/results \
  -v "$PWD/tests/security:/zap/plan:ro" -v "$PWD/zap-results:/zap/results" \
  ghcr.io/zaproxy/zaproxy:stable zap.sh -cmd -autorun /zap/plan/zap.yaml
./scripts/zap-summary.sh zap-results/zap-report.json
```
