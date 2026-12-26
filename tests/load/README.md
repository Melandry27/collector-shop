# Tests de charge k6

Carte S4-01 · Critères C5, C6 et C7. Seuils : indicateur IQ4 ([indicateurs-qualite.md](../../docs/process/indicateurs-qualite.md)).

| Scénario | Parcours | Profil par défaut |
|---|---|---|
| `publish-article.js` | Connexion du vendeur (OIDC avec PKCE), URL pré-signée, envoi de la photo dans S3, publication (US-02, US-03) | 5 utilisateurs virtuels, 1 min 30 |
| `catalog-read.js` | Lecture anonyme : liste, liste filtrée, détail (US-05) | 5 → 15 → **60 req/s**, plateau de 3 min |

Un test échoue si p95 ≥ 800 ms, si le taux d'erreur atteint 1 % ou si aucune requête n'a abouti (seuils bloquants). Le résumé compare aussi les mesures aux cibles : p95 ≤ 300 ms, erreurs ≤ 0,1 %.

## Pendant une session du lab

```bash
./scripts/load-test.sh                                  # depuis le poste
gh workflow run load-test.yml --ref main                # ou depuis GitHub Actions (téléphone compris)
```

Les deux enchaînent les scénarios, relèvent le HPA toutes les 10 s et **suppriment un pod** au milieu du plateau. Résultats : `rapport.md`, `scaling.csv` et les fichiers JSON de k6.

GitHub Actions est conseillé pour la mesure : les runners sont proches de us-east-1. Depuis la France, la distance ajoute environ 100 ms à chaque requête.

À filmer en même temps : `kubectl -n collector get hpa -w` et le dashboard Grafana « disponibilité et montée en charge ».

## Pourquoi 60 req/s

Sur la pile locale (26/12/2026), une requête au catalogue a coûté environ 6,6 ms de CPU à `catalog-service` (signature des URL de photos comprise). À 60 req/s, cela fait environ 0,4 CPU, alors que le HPA vise 70 m par pod (70 % de 100 m) : il doit monter à son plafond de 6 pods. À recalibrer après la première mesure sur EKS (`PEAK_RPS`).

## En local

```bash
INSECURE_TLS=true BASE_URL=https://localhost:8443 SELLER_PASSWORD=… k6 run tests/load/publish-article.js
```

Les cookies de Keycloak exigent HTTPS : la connexion échoue derrière une URL en `http://`.
