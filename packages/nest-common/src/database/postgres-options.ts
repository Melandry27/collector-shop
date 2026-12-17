import { readFileSync } from 'node:fs';
import type { DataSourceOptions, MixedList } from 'typeorm';
import type { BaseEnvironment } from '../environment.js';

export const DATABASE_SETTING_KEYS = [
  'DB_HOST',
  'DB_PORT',
  'DB_USER',
  'DB_PASSWORD',
  'DB_NAME',
  'DB_SSL_MODE',
  'DB_SSL_CA_FILE',
  'DB_MIGRATIONS',
] as const;

export type DatabaseSettings = Pick<BaseEnvironment, (typeof DATABASE_SETTING_KEYS)[number]>;

export interface DatabaseSchema {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type -- type attendu par TypeORM
  entities: MixedList<Function>;
  // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type -- type attendu par TypeORM
  migrations: MixedList<Function>;
}

/** Options TLS de la connexion, selon DB_SSL_MODE. */
export function buildSslOptions(settings: Pick<DatabaseSettings, 'DB_SSL_MODE' | 'DB_SSL_CA_FILE'>) {
  switch (settings.DB_SSL_MODE) {
    case 'disable':
      return false;
    case 'require':
      // Chiffré mais sans authentifier le serveur : écart assumé du POC (plan de remédiation).
      return { rejectUnauthorized: false };
    case 'verify-full':
      if (!settings.DB_SSL_CA_FILE) {
        throw new Error('DB_SSL_CA_FILE est obligatoire avec DB_SSL_MODE=verify-full');
      }
      return { rejectUnauthorized: true, ca: readFileSync(settings.DB_SSL_CA_FILE, 'utf8') };
  }
}

/**
 * Options TypeORM communes aux services. Le schéma est géré uniquement par les migrations
 * (`synchronize: false`) : aucune modification implicite de la base en production.
 */
export function createPostgresOptions(settings: DatabaseSettings, schema: DatabaseSchema): DataSourceOptions {
  return {
    type: 'postgres',
    host: settings.DB_HOST,
    port: settings.DB_PORT,
    username: settings.DB_USER,
    password: settings.DB_PASSWORD,
    database: settings.DB_NAME,
    ssl: buildSslOptions(settings),
    // gen_random_uuid() est natif depuis PostgreSQL 13 : aucune extension à installer sur RDS.
    uuidExtension: 'pgcrypto',
    entities: schema.entities,
    migrations: schema.migrations,
    migrationsRun: settings.DB_MIGRATIONS === 'run',
    // Une transaction par migration : un échec n'applique pas la migration à moitié.
    migrationsTransactionMode: 'each',
    synchronize: false,
    logging: ['error', 'migration'],
    // Taille du pool par réplica : RDS db.t3.micro accepte environ 80 connexions pour tous les services.
    extra: { max: 10 },
  };
}
