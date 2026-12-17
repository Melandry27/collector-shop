import { AuthModule, MetricsModule } from '@collector/nest-common';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TerminusModule } from '@nestjs/terminus';
import { ArticlesModule } from './articles/articles.module.js';
import { CategoriesModule } from './categories/categories.module.js';
import { validateEnvironment } from './config/environment.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthController } from './health/health.controller.js';
import { InfoController } from './info/info.controller.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, validate: validateEnvironment }),
    TerminusModule,
    MetricsModule.forRoot({ serviceName: 'catalog-service' }),
    // Jetons Keycloak : toutes les routes sont protégées sauf celles marquées @Public() (S3-01).
    AuthModule.forRootFromConfig(),
    DatabaseModule,
    CategoriesModule,
    ArticlesModule,
  ],
  controllers: [HealthController, InfoController],
})
export class AppModule {}
