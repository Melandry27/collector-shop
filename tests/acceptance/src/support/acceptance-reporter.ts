import { appendFileSync, writeFileSync } from 'node:fs';
import type { Reporter, TestModule } from 'vitest/node';

const LABELS = { passed: 'Conforme', failed: 'ÉCHEC', skipped: 'Non exécuté', pending: 'Non exécuté' } as const;

/**
 * Rapport de recette (politique de tests, section 7) : un scénario Gherkin par ligne, avec son résultat.
 * Écrit dans acceptance-report.md et, dans GitHub Actions, dans le résumé du job.
 */
export class AcceptanceReporter implements Reporter {
  onTestRunEnd(modules: readonly TestModule[]): void {
    const rows = modules
      .flatMap((module) => [...module.children.allTests()])
      .map((test) => ({ story: test.fullName.split(' > ')[0] ?? '', name: test.name, state: test.result().state }))
      .sort((a, b) => a.story.localeCompare(b.story, 'fr', { numeric: true }));
    const passed = rows.filter((row) => row.state === 'passed').length;
    const report = [
      `### Recette : ${passed} scénarios conformes sur ${rows.length}`,
      '',
      `Exécutée le ${new Date().toISOString().slice(0, 10)}, version \`${process.env.GITHUB_SHA?.slice(0, 7) ?? 'locale'}\`.`,
      '',
      '| Story | Scénario | Résultat |',
      '|---|---|---|',
      ...rows.map((row) => `| ${row.story} | ${row.name.replaceAll('|', '/')} | ${LABELS[row.state]} |`),
      '',
    ].join('\n');
    writeFileSync('acceptance-report.md', report);
    if (process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
    }
  }
}
