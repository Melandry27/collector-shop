import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    testRabbitMqUrl: string;
  }
}

/** Broker des tests d'intégration : TEST_RABBITMQ_URL, sinon conteneur RabbitMQ 4 (Testcontainers). */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  if (process.env.TEST_RABBITMQ_URL) {
    project.provide('testRabbitMqUrl', process.env.TEST_RABBITMQ_URL);
    return () => Promise.resolve();
  }
  const { RabbitMQContainer } = await import('@testcontainers/rabbitmq');
  const container = await new RabbitMQContainer('rabbitmq:4-alpine').start();
  project.provide('testRabbitMqUrl', container.getAmqpUrl());
  return async () => {
    await container.stop();
  };
}
