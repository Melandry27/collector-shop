import { configureApp } from '@collector/nest-common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { EnvironmentVariables } from './config/environment.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService<EnvironmentVariables, true>);

  const apiPrefix = config.get('API_PREFIX', { infer: true });
  configureApp(app, { apiPrefix });

  // Contrat OpenAPI publié avec le service : interface Swagger sur /<préfixe>/docs, JSON sur /<préfixe>/docs-json.
  const openApi = new DocumentBuilder()
    .setTitle('Collector.shop — catalog-service')
    .setDescription('Catalogue, publication d’articles et contrôle automatique')
    .setVersion(config.get('APP_VERSION', { infer: true }))
    .addBearerAuth()
    .build();
  SwaggerModule.setup(`${apiPrefix}/docs`, app, () => SwaggerModule.createDocument(app, openApi));

  await app.listen(config.get('PORT', { infer: true }), '0.0.0.0');
}

void bootstrap();
