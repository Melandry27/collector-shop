import { randomBytes, randomUUID } from 'node:crypto';
import { configureApp, JWT_KEY_RESOLVER } from '@collector/nest-common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey } from 'jose';
import pg from 'pg';
import type { DataSource } from 'typeorm';
import { inject, vi } from 'vitest';
import { PhotoStorageService, type StoredPhoto } from '../photos/photo-storage.service.js';

export const TEST_ISSUER = 'http://localhost:8080/realms/collector';

export interface TestUser {
  id: string;
  username: string;
  roles: string[];
}

export interface TestApp {
  app: INestApplication;
  dataSource: DataSource;
  /** Exchange RabbitMQ propre à ce fichier de test. */
  exchange: string;
  /** Bucket S3 simulé : photos « envoyées », lues par le contrôle automatique (HeadObject). */
  photos: Map<string, StoredPhoto>;
  /** Mises à jour d'étiquettes demandées à S3 après chaque enregistrement d'article. */
  photoTagUpdates: { attached: string[]; detached: string[] }[];
  /** Jeton d'accès signé par la clé de test, au format Keycloak. */
  tokenFor(user: TestUser): Promise<string>;
  close(): Promise<void>;
}

export const newUser = (roles: string[], username = 'test-user'): TestUser => ({ id: randomUUID(), username, roles });

/**
 * Application catalog-service complète sur une base PostgreSQL neuve (migrations appliquées au démarrage).
 * Seuls les appels externes sont simulés : clés publiques de Keycloak (JWKS) et lecture des photos dans S3.
 * La signature des URL pré-signées reste celle du SDK AWS (calcul local, sans réseau).
 */
export async function createTestApp(env: Record<string, string> = {}): Promise<TestApp> {
  const server = inject('testDatabaseServer');
  const database = `catalog_test_${randomBytes(6).toString('hex')}`;
  const admin = new pg.Client({ ...server, database: 'postgres' });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${database}`);
  await admin.end();

  // ConfigModule lit process.env à l'import d'AppModule : variables posées avant l'import dynamique.
  Object.assign(process.env, {
    DB_HOST: server.host,
    DB_PORT: String(server.port),
    DB_USER: server.user,
    DB_PASSWORD: server.password,
    DB_NAME: database,
    DB_SSL_MODE: 'disable',
    OIDC_ISSUER: TEST_ISSUER,
    S3_ENDPOINT: 'http://localhost:9000',
    S3_ACCESS_KEY: 'test',
    S3_SECRET_KEY: 'test-secret',
    RABBITMQ_URL: inject('testRabbitMqUrl'),
    // Un exchange par fichier de test : les fichiers s'exécutent en parallèle sur le même broker.
    RABBITMQ_EXCHANGE: `collector.events.${database}`,
    // Relève de l'outbox déclenchée par les tests (OutboxRelay.relayOnce), pas par le minuteur.
    OUTBOX_POLL_INTERVAL_MS: '60000',
    ...env,
  });
  const { AppModule } = await import('../app.module.js');

  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'test-key', alg: 'RS256', use: 'sig' };
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(JWT_KEY_RESOLVER)
    .useValue(createLocalJWKSet({ keys: [jwk] }))
    .compile();
  const app = moduleRef.createNestApplication({ logger: ['error'] });
  configureApp(app, { apiPrefix: 'api/catalog' });
  await app.init();

  const photos = new Map<string, StoredPhoto>();
  const storage = app.get(PhotoStorageService);
  vi.spyOn(storage, 'findPhoto').mockImplementation((key) => Promise.resolve(photos.get(key) ?? null));
  const photoTagUpdates: { attached: string[]; detached: string[] }[] = [];
  vi.spyOn(storage, 'updateAttachment').mockImplementation((attached, detached) => {
    photoTagUpdates.push({ attached: [...attached], detached: [...detached] });
    return Promise.resolve();
  });

  const sign = (user: TestUser, key: CryptoKey) =>
    new SignJWT({ preferred_username: user.username, realm_access: { roles: user.roles } })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
      .setSubject(user.id)
      .setIssuer(TEST_ISSUER)
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(key);

  return {
    app,
    dataSource: app.get<DataSource>(getDataSourceToken()),
    photos,
    photoTagUpdates,
    exchange: process.env.RABBITMQ_EXCHANGE!,
    tokenFor: (user) => sign(user, privateKey),
    close: async () => {
      await app.close();
      const cleanup = new pg.Client({ ...server, database: 'postgres' });
      await cleanup.connect();
      await cleanup.query(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
      await cleanup.end();
    },
  };
}
