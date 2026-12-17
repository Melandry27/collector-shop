import type { TestProject } from 'vitest/node';

export interface TestDatabaseServer {
  host: string;
  port: number;
  user: string;
  password: string;
}

declare module 'vitest' {
  export interface ProvidedContext {
    testDatabaseServer: TestDatabaseServer;
  }
}

/**
 * Serveur PostgreSQL partagé par les tests d'intégration.
 * - Par défaut : conteneur postgres:17-alpine démarré par Testcontainers (Docker requis), même version que RDS.
 * - Si TEST_DB_HOST est défini : serveur existant (poste sans Docker), sans conteneur.
 */
export default async function setup(project: TestProject): Promise<(() => Promise<void>) | undefined> {
  if (process.env.TEST_DB_HOST) {
    project.provide('testDatabaseServer', {
      host: process.env.TEST_DB_HOST,
      port: Number(process.env.TEST_DB_PORT ?? 5432),
      user: process.env.TEST_DB_USER ?? 'postgres',
      password: process.env.TEST_DB_PASSWORD ?? '',
    });
    return undefined;
  }

  const { PostgreSqlContainer } = await import('@testcontainers/postgresql');
  const container = await new PostgreSqlContainer('postgres:17-alpine')
    .withUsername('collector')
    .withPassword('collector-test')
    .withDatabase('collector')
    .start();
  project.provide('testDatabaseServer', {
    host: container.getHost(),
    port: container.getPort(),
    user: container.getUsername(),
    password: container.getPassword(),
  });
  return async () => {
    await container.stop();
  };
}
