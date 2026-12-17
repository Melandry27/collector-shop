import { fileURLToPath } from 'node:url';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC compile les décorateurs avec leurs métadonnées (emitDecoratorMetadata),
// indispensables à l'injection de dépendances de NestJS ; esbuild, utilisé par défaut, ne le fait pas.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  resolve: {
    // Les tests utilisent les sources des paquets partagés : pas besoin de les compiler avant.
    alias: {
      '@collector/contracts': fileURLToPath(new URL('../../packages/contracts/src/index.ts', import.meta.url)),
      '@collector/nest-common': fileURLToPath(new URL('../../packages/nest-common/src/index.ts', import.meta.url)),
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: { name: 'unit', include: ['src/**/*.spec.ts'] },
      },
      {
        // Tests d'intégration : application complète sur un vrai PostgreSQL 17 (Testcontainers,
        // ou serveur désigné par TEST_DB_HOST). Une base neuve par fichier de test.
        extends: true,
        test: {
          name: 'integration',
          include: ['src/**/*.int-spec.ts'],
          globalSetup: ['src/testing/global-setup.ts'],
          testTimeout: 30_000,
          hookTimeout: 120_000,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'lcov'],
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.spec.ts', 'src/**/*.int-spec.ts', 'src/testing/**', 'src/main.ts', 'src/index.ts', 'src/database/data-source.ts'],
    },
  },
});
