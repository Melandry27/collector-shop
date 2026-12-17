import { bootstrapService } from '@collector/nest-common';
import { AppModule } from './app.module.js';

void bootstrapService(AppModule, {
  title: 'Collector.shop — notification-service',
  description: 'Centres d’intérêt et notifications des acheteurs',
});
