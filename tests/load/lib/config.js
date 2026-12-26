// Réglages communs aux scénarios k6. Seuils : indicateur IQ4 (docs/process/indicateurs-qualite.md).
import { textSummary } from './summary.js';

export const BASE_URL = (__ENV.BASE_URL || 'http://localhost:8088').replace(/\/$/, '');

export const TARGET = { p95: 300, errorRate: 0.001 };
export const BLOCKING = { p95: 800, errorRate: 0.01 };

/** Certificat auto-signé du POC : INSECURE_TLS=true. À retirer avec un certificat de confiance. */
export const commonOptions = {
  insecureSkipTLSVerify: __ENV.INSECURE_TLS === 'true',
  // Requêtes de préparation (connexion, envoi de photo) exclues : seules celles de l'API sont jugées.
  thresholds: {
    'http_req_duration{kind:api}': [`p(95)<${BLOCKING.p95}`],
    'http_req_failed{kind:api}': [`rate<${BLOCKING.errorRate}`],
    // Sans aucune requête, les deux seuils précédents seraient « respectés » : un test vide doit échouer.
    'http_reqs{kind:api}': ['count>0'],
    checks: ['rate>0.99'],
  },
  summaryTrendStats: ['avg', 'med', 'p(95)', 'p(99)', 'max'],
};

/** Résumé dans la console, en Markdown (rapport) et en JSON (preuve). */
export function summaryFor(scenario) {
  return (data) => {
    const report = textSummary(scenario, data, TARGET, BLOCKING);
    const directory = __ENV.RESULTS_DIR || '.';
    return {
      stdout: `\n${report}\n`,
      [`${directory}/k6-${scenario}.md`]: report,
      [`${directory}/k6-${scenario}.json`]: JSON.stringify(data, null, 2),
    };
  };
}
