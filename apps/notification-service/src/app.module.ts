import { AuthModule, DatabaseModule, HealthModule, MetricsModule, RabbitMqModule } from '@collector/nest-common';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnvironment } from './config/environment.js';
import { NOTIFICATION_SCHEMA } from './database/schema.js';
import { ArticlePublieConsumer } from './events/article-publie.consumer.js';
import { InfoController } from './info/info.controller.js';
import { InterestsController } from './interests/interests.controller.js';
import { NotificationsController } from './notifications/notifications.controller.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, validate: validateEnvironment }),
    HealthModule,
    MetricsModule.forRoot({ serviceName: 'notification-service' }),
    // Jetons Keycloak : toutes les routes sont protégées sauf celles marquées @Public() (S3-01).
    AuthModule.forRootFromConfig(),
    DatabaseModule.forRootFromConfig(NOTIFICATION_SCHEMA),
    RabbitMqModule.forRootFromConfig(),
  ],
  controllers: [InfoController, InterestsController, NotificationsController],
  providers: [ArticlePublieConsumer],
})
export class AppModule {}
