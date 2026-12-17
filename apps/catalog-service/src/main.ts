import { bootstrapService } from '@collector/nest-common';
import { AppModule } from './app.module.js';

void bootstrapService(AppModule, {
  title: 'Collector.shop — catalog-service',
  description: 'Catalogue, publication d’articles et contrôle automatique',
});
