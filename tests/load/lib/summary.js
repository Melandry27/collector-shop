const ms = (value) => (value === undefined ? 'n. d.' : `${value.toFixed(0)} ms`);
const percent = (value) => `${(value * 100).toFixed(2)} %`;

function verdict(value, target, blocking) {
  if (value === undefined) return 'non mesuré';
  if (value <= target) return 'cible atteinte';
  return value < blocking ? 'sous le seuil bloquant, cible non atteinte' : 'SEUIL BLOQUANT DÉPASSÉ';
}

/** Tableau Markdown des mesures d'IQ4, à reporter dans docs/process/indicateurs-qualite.md. */
export function textSummary(scenario, data, target, blocking) {
  const requests = data.metrics['http_reqs{kind:api}']?.values.count ?? 0;
  // k6 renvoie des zéros quand rien n'a été mesuré : à ne pas présenter comme un bon résultat.
  const duration = (requests > 0 && data.metrics['http_req_duration{kind:api}']?.values) || {};
  const failed = requests > 0 ? data.metrics['http_req_failed{kind:api}']?.values : undefined;
  const seconds = data.state.testRunDurationMs / 1000;
  return [
    `### Test de charge k6 : ${scenario}`,
    '',
    '| Mesure | Valeur | Verdict (IQ4) |',
    '|---|---|---|',
    `| Requêtes à l'API | ${requests} en ${seconds.toFixed(0)} s (${(requests / seconds).toFixed(1)} req/s en moyenne) | |`,
    `| Latence médiane | ${ms(duration.med)} | |`,
    `| Latence p95 | ${ms(duration['p(95)'])} | ${verdict(duration['p(95)'], target.p95, blocking.p95)} |`,
    `| Latence p99 | ${ms(duration['p(99)'])} | |`,
    `| Taux d'erreur | ${failed ? percent(failed.rate) : 'n. d.'} | ${verdict(failed?.rate, target.errorRate, blocking.errorRate)} |`,
    `| Itérations abandonnées | ${data.metrics.dropped_iterations?.values.count ?? 0} | |`,
    `| Utilisateurs virtuels (maximum) | ${data.metrics.vus_max?.values.max ?? 'n. d.'} | |`,
    '',
  ].join('\n');
}
