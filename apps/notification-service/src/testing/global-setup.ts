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
    testRabbitMqUrl: string;
  }
}

/**
 * Serveurs partagés par les tests d'intégration :
 * - PostgreSQL 17 (même version que RDS), ou le serveur désigné par TEST_DB_HOST ;
 * - RabbitMQ 4, ou le broker désigné par TEST_RABBITMQ_URL.
 * Sans ces variables, Testcontainers démarre les conteneurs (Docker requis).
 */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const stops: (() => Promise<unknown>)[] = [];

  if (process.env.TEST_DB_HOST) {
    project.provide('testDatabaseServer', {
      host: process.env.TEST_DB_HOST,
      port: Number(process.env.TEST_DB_PORT ?? 5432),
      user: process.env.TEST_DB_USER ?? 'postgres',
      password: process.env.TEST_DB_PASSWORD ?? '',
    });
  } else {
    const { PostgreSqlContainer } = await import('@testcontainers/postgresql');
    const postgres = await new PostgreSqlContainer('postgres:17-alpine')
      .withUsername('collector')
      .withPassword('collector-test')
      .withDatabase('collector')
      .start();
    stops.push(() => postgres.stop());
    project.provide('testDatabaseServer', {
      host: postgres.getHost(),
      port: postgres.getPort(),
      user: postgres.getUsername(),
      password: postgres.getPassword(),
    });
  }

  if (process.env.TEST_RABBITMQ_URL) {
    project.provide('testRabbitMqUrl', process.env.TEST_RABBITMQ_URL);
  } else {
    const { RabbitMQContainer } = await import('@testcontainers/rabbitmq');
    const rabbitMq = await new RabbitMQContainer('rabbitmq:4-alpine').start();
    stops.push(() => rabbitMq.stop());
    project.provide('testRabbitMqUrl', rabbitMq.getAmqpUrl());
  }

  return async () => {
    await Promise.all(stops.map((stop) => stop()));
  };
}
