# Tests transverses

| Dossier | Type | Outil | Carte |
|---|---|---|---|
| `acceptance/` | Acceptation : les deux services ensemble, scénarios Gherkin | Vitest, Supertest, Testcontainers | S3-06 |
| `load/` | Charge et montée en charge | k6 | S4-01 |
| `security/` | Analyse dynamique (DAST) passive | OWASP ZAP | S4-02 |
| `e2e/` | Bout en bout (bonus) | Playwright | S3-10 |

Les tests unitaires et d'intégration vivent dans chaque service (`*.spec.ts` et `*.int-spec.ts`).
