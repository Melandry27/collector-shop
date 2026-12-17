import { AuthModule, DatabaseModule, HealthModule, MetricsModule, RabbitMqModule } from '@collector/nest-common';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ArticlesModule } from './articles/articles.module.js';
import { CategoriesModule } from './categories/categories.module.js';
import { validateEnvironment } from './config/environment.js';
import { CATALOG_SCHEMA } from './database/schema.js';
import { OutboxModule } from './outbox/outbox.module.js';
import { InfoController } from './info/info.controller.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, validate: validateEnvironment }),
    HealthModule,
    MetricsModule.forRoot({ serviceName: 'catalog-service' }),
    // Jetons Keycloak : toutes les routes sont protégées sauf celles marquées @Public() (S3-01).
    AuthModule.forRootFromConfig(),
    DatabaseModule.forRootFromConfig(CATALOG_SCHEMA),
    RabbitMqModule.forRootFromConfig(),
    CategoriesModule,
    ArticlesModule,
    OutboxModule,
  ],
  controllers: [InfoController],
})
export class AppModule {}
