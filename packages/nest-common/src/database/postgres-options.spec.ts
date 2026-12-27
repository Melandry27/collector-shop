import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BaseEnvironment, createEnvironmentValidator } from '../environment.js';
import { buildSslOptions, createPostgresOptions } from './postgres-options.js';

const validate = createEnvironmentValidator(BaseEnvironment);
const schema = { entities: [], migrations: [] };

describe('options PostgreSQL', () => {
  it('ne modifie jamais le schéma implicitement et applique les migrations au démarrage par défaut', () => {
    const options = createPostgresOptions(validate({}), schema);
    expect(options).toMatchObject({
      type: 'postgres',
      host: 'localhost',
      port: 5432,
      synchronize: false,
      migrationsRun: true,
      ssl: false,
      uuidExtension: 'pgcrypto',
    });
  });

  it('peut déléguer les migrations à un Job séparé', () => {
    expect(createPostgresOptions(validate({ DB_MIGRATIONS: 'skip' }), schema).migrationsRun).toBe(false);
  });

  it('limite le nombre de connexions par pod', () => {
    expect(createPostgresOptions(validate({}), schema).extra).toEqual({ max: 10 });
    expect(createPostgresOptions(validate({ DB_POOL_MAX: '5' }), schema).extra).toEqual({ max: 5 });
    expect(() => validate({ DB_POOL_MAX: '0' })).toThrow('Configuration invalide');
  });

  it('chiffre sans vérifier le certificat en mode require (POC)', () => {
    expect(buildSslOptions({ DB_SSL_MODE: 'require' })).toEqual({ rejectUnauthorized: false });
  });

  it('vérifie le certificat avec l’autorité fournie en mode verify-full', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'ca-')), 'rds-ca.pem');
    writeFileSync(file, 'CERTIFICAT');
    expect(buildSslOptions({ DB_SSL_MODE: 'verify-full', DB_SSL_CA_FILE: file })).toEqual({
      rejectUnauthorized: true,
      ca: 'CERTIFICAT',
    });
  });

  it('refuse verify-full sans autorité de certification', () => {
    expect(() => buildSslOptions({ DB_SSL_MODE: 'verify-full' })).toThrow('DB_SSL_CA_FILE');
  });

  it.each([
    ['mode TLS inconnu', { DB_SSL_MODE: 'prefer' }],
    ['URL RabbitMQ sans protocole AMQP', { RABBITMQ_URL: 'http://rabbitmq:5672' }],
  ])('refuse la configuration : %s', (_case, env) => {
    expect(() => validate(env)).toThrow('Configuration invalide');
  });
});

describe('DatabaseModule', () => {
  it('construit les options TypeORM à partir des variables validées', async () => {
    const { databaseOptionsFromConfig, DatabaseModule } = await import('./database.module.js');
    const env = validate({ DB_HOST: 'rds.internal', DB_NAME: 'catalog', DB_SSL_MODE: 'require' });
    const options = databaseOptionsFromConfig({ get: (key: string) => env[key as keyof typeof env] } as never, schema);
    expect(options).toMatchObject({
      host: 'rds.internal',
      database: 'catalog',
      ssl: { rejectUnauthorized: false },
      retryAttempts: 5,
    });
    expect(DatabaseModule.forRootFromConfig(schema).module).toBe(DatabaseModule);
  });
});
