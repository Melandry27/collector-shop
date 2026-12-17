import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC compile les décorateurs avec leurs métadonnées (emitDecoratorMetadata),
// indispensables à l'injection de dépendances de NestJS ; esbuild, utilisé par défaut, ne le fait pas.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    projects: [
      { extends: true, test: { name: 'unit', include: ['src/**/*.spec.ts'] } },
      {
        // Client RabbitMQ contre un vrai broker (Testcontainers, ou TEST_RABBITMQ_URL).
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
      exclude: ['src/**/*.spec.ts', 'src/**/*.int-spec.ts', 'src/testing/**', 'src/main.ts', 'src/index.ts', 'src/bootstrap.ts'],
    },
  },
});
