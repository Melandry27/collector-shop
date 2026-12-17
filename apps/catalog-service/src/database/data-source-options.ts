import { readFileSync } from 'node:fs';
import type { DataSourceOptions } from 'typeorm';
import { ArticlePhoto } from '../articles/article-photo.entity.js';
import { Article } from '../articles/article.entity.js';
import { PriceHistory } from '../articles/price-history.entity.js';
import { Category } from '../categories/category.entity.js';
import type { EnvironmentVariables } from '../config/environment.js';
import { OutboxEvent } from '../outbox/outbox-event.entity.js';
import { Shop } from '../shops/shop.entity.js';
import { InitialSchema1766000000000 } from './migrations/1766000000000-initial-schema.js';
import { Outbox1766100000000 } from './migrations/1766100000000-outbox.js';

export const ENTITIES = [Category, Shop, Article, ArticlePhoto, PriceHistory, OutboxEvent];
export const MIGRATIONS = [InitialSchema1766000000000, Outbox1766100000000];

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

export type DatabaseSettings = Pick<EnvironmentVariables, (typeof DATABASE_SETTING_KEYS)[number]>;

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
 * Options TypeORM du catalogue. Le schéma est géré uniquement par les migrations
 * (`synchronize: false`) : aucune modification implicite de la base en production.
 */
export function createDataSourceOptions(settings: DatabaseSettings): DataSourceOptions {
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
    entities: ENTITIES,
    migrations: MIGRATIONS,
    migrationsRun: settings.DB_MIGRATIONS === 'run',
    // Une transaction par migration : un échec n'applique pas la migration à moitié.
    migrationsTransactionMode: 'each',
    synchronize: false,
    logging: ['error', 'migration'],
    // Taille du pool par réplica : RDS db.t3.micro accepte environ 80 connexions.
    extra: { max: 10 },
  };
}
