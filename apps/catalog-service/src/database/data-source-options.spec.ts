import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateEnvironment } from '../config/environment.js';
import { buildSslOptions, createDataSourceOptions } from './data-source-options.js';

describe('options de la base de données', () => {
  it('ne modifie jamais le schéma implicitement et applique les migrations au démarrage par défaut', () => {
    const options = createDataSourceOptions(validateEnvironment({}));
    expect(options).toMatchObject({ type: 'postgres', synchronize: false, migrationsRun: true, ssl: false });
  });

  it('peut déléguer les migrations à un Job séparé', () => {
    expect(createDataSourceOptions(validateEnvironment({ DB_MIGRATIONS: 'skip' })).migrationsRun).toBe(false);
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

  it('refuse un mode TLS inconnu dans la configuration', () => {
    expect(() => validateEnvironment({ DB_SSL_MODE: 'prefer' })).toThrow('Configuration invalide');
  });
});
