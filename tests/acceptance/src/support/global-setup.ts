import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { exportJWK, generateKeyPair, type JWK } from 'jose';
import type { TestProject } from 'vitest/node';

export interface Dependencies {
  database: { host: string; port: number; user: string; password: string };
  rabbitMqUrl: string;
  s3: { endpoint: string; accessKey: string; secretKey: string };
  /** Émetteur simulé : sert la JWKS que les services lisent par HTTP, comme celle de Keycloak. */
  issuer: string;
  signingKey: JWK;
}

declare module 'vitest' {
  export interface ProvidedContext {
    dependencies: Dependencies;
  }
}

type Stop = () => Promise<unknown>;

async function startDatabase(stops: Stop[]): Promise<Dependencies['database']> {
  if (process.env.TEST_DB_HOST) {
    return {
      host: process.env.TEST_DB_HOST,
      port: Number(process.env.TEST_DB_PORT ?? 5432),
      user: process.env.TEST_DB_USER ?? 'postgres',
      password: process.env.TEST_DB_PASSWORD ?? '',
    };
  }
  const { PostgreSqlContainer } = await import('@testcontainers/postgresql');
  const container = await new PostgreSqlContainer('postgres:17-alpine').start();
  stops.push(() => container.stop());
  return {
    host: container.getHost(),
    port: container.getPort(),
    user: container.getUsername(),
    password: container.getPassword(),
  };
}

async function startRabbitMq(stops: Stop[]): Promise<string> {
  if (process.env.TEST_RABBITMQ_URL) return process.env.TEST_RABBITMQ_URL;
  const { RabbitMQContainer } = await import('@testcontainers/rabbitmq');
  const container = await new RabbitMQContainer('rabbitmq:4-alpine').start();
  stops.push(() => container.stop());
  return container.getAmqpUrl();
}

/** RustFS, comme dans docker compose : les photos sont vraiment envoyées par URL pré-signée. */
async function startS3(stops: Stop[]): Promise<Dependencies['s3']> {
  const credentials = { accessKey: 'acceptance', secretKey: 'acceptance-secret' };
  if (process.env.TEST_S3_ENDPOINT) return { endpoint: process.env.TEST_S3_ENDPOINT, ...credentials };
  const { GenericContainer, Wait } = await import('testcontainers');
  const container = await new GenericContainer('rustfs/rustfs:latest')
    .withEnvironment({
      RUSTFS_VOLUMES: '/data',
      RUSTFS_ADDRESS: '0.0.0.0:9000',
      RUSTFS_ACCESS_KEY: credentials.accessKey,
      RUSTFS_SECRET_KEY: credentials.secretKey,
    })
    .withExposedPorts(9000)
    .withWaitStrategy(Wait.forHttp('/health', 9000))
    .start();
  stops.push(() => container.stop());
  return { endpoint: `http://${container.getHost()}:${container.getMappedPort(9000)}`, ...credentials };
}

async function startIssuer(stops: Stop[]): Promise<Pick<Dependencies, 'issuer' | 'signingKey'>> {
  const { privateKey, publicKey } = await generateKeyPair('RS256', { extractable: true });
  const keys = [{ ...(await exportJWK(publicKey)), kid: 'acceptance', alg: 'RS256', use: 'sig' }];
  const server = createServer((_request, response) => {
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify({ keys }));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  stops.push(() => new Promise((resolve) => server.close(resolve)));
  const { port } = server.address() as AddressInfo;
  return { issuer: `http://127.0.0.1:${port}/realms/collector`, signingKey: await exportJWK(privateKey) };
}

/**
 * Dépendances réelles partagées par tous les fichiers : PostgreSQL 17, RabbitMQ 4 et RustFS (Testcontainers,
 * ou serveurs désignés par TEST_DB_HOST, TEST_RABBITMQ_URL et TEST_S3_ENDPOINT). Seul Keycloak est simulé.
 */
export default async function setup(project: TestProject): Promise<Stop> {
  const stops: Stop[] = [];
  const [database, rabbitMqUrl, s3, issuer] = await Promise.all([
    startDatabase(stops),
    startRabbitMq(stops),
    startS3(stops),
    startIssuer(stops),
  ]);
  project.provide('dependencies', { database, rabbitMqUrl, s3, ...issuer });
  return () => Promise.all(stops.map((stop) => stop()));
}
