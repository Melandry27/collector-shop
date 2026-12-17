import { DynamicModule, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule, type TypeOrmModuleOptions } from '@nestjs/typeorm';
import { createPostgresOptions, DATABASE_SETTING_KEYS, type DatabaseSchema, type DatabaseSettings } from './postgres-options.js';

/** Options TypeORM construites à partir des variables DB_* validées. */
export function databaseOptionsFromConfig(
  config: Pick<ConfigService<DatabaseSettings, true>, 'get'>,
  schema: DatabaseSchema,
): TypeOrmModuleOptions {
  const settings = Object.fromEntries(DATABASE_SETTING_KEYS.map((key) => [key, config.get(key)])) as DatabaseSettings;
  return {
    ...createPostgresOptions(settings, schema),
    // Au démarrage, quelques essais seulement : Kubernetes redémarre le pod si la base reste absente.
    retryAttempts: 5,
    retryDelay: 2000,
  };
}

/** Connexion PostgreSQL d'un service (Amazon RDS sur EKS, conteneur postgres en local). */
@Module({})
export class DatabaseModule {
  /** Connexion configurée par les variables DB_* de BaseEnvironment. */
  static forRootFromConfig(schema: DatabaseSchema): DynamicModule {
    return {
      module: DatabaseModule,
      imports: [
        TypeOrmModule.forRootAsync({
          inject: [ConfigService],
          useFactory: (config: ConfigService<DatabaseSettings, true>) => databaseOptionsFromConfig(config, schema),
        }),
      ],
    };
  }
}
