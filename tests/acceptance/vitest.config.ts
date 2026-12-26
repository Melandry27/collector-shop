import { defineConfig } from 'vitest/config';
import { AcceptanceReporter } from './src/support/acceptance-reporter.js';

export default defineConfig({
  test: {
    include: ['src/**/*.acceptance.spec.ts'],
    globalSetup: ['src/support/global-setup.ts'],
    // Chaque fichier démarre ses deux services : au plus 3 à la fois sur un runner de la CI.
    maxWorkers: 3,
    testTimeout: 30_000,
    hookTimeout: 180_000,
    reporters: ['default', new AcceptanceReporter()],
  },
});
