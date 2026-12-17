import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { EnvironmentVariables } from '../config/environment.js';
import { createDataSourceOptions, DATABASE_SETTING_KEYS, type DatabaseSettings } from './data-source-options.js';

/** Connexion PostgreSQL (Amazon RDS sur EKS, conteneur postgres en local). */
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>) => ({
        ...createDataSourceOptions(
          Object.fromEntries(DATABASE_SETTING_KEYS.map((key) => [key, config.get(key)])) as DatabaseSettings,
        ),
        // Au démarrage, quelques essais seulement : Kubernetes redémarre le pod si la base reste absente.
        retryAttempts: 5,
        retryDelay: 2000,
      }),
    }),
  ],
})
export class DatabaseModule {}
