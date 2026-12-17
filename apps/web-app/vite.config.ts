import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** Sert le service worker de MSW en mode « mock », sans le copier dans public/ (donc jamais dans dist/). */
function mockServiceWorker(): Plugin {
  return {
    name: 'mock-service-worker',
    apply: (_config, env) => env.command === 'serve' && env.mode === 'mock',
    configureServer(server) {
      const file = createRequire(import.meta.url).resolve('msw/mockServiceWorker.js');
      server.middlewares.use('/mockServiceWorker.js', (_request, response) => {
        response.setHeader('Content-Type', 'text/javascript');
        response.end(readFileSync(file));
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), mockServiceWorker()],
  server: {
    port: 5173,
    // En développement, les API locales sont jointes par les mêmes chemins relatifs qu'en production.
    proxy: {
      '/api/catalog': 'http://localhost:3000',
      '/api/notifications': 'http://localhost:3001',
    },
  },
  build: {
    sourcemap: false,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'lcov'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/main.tsx', 'src/**/*.test.{ts,tsx}', 'src/test-setup.ts', 'src/vite-env.d.ts', 'src/auth/test-utils.tsx', 'src/mocks/browser.ts'],
    },
  },
});
