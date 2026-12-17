import type { Type } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { configureApp } from './configure-app.js';
import type { BaseEnvironment } from './environment.js';
import { configureOpenApi } from './openapi.js';

export interface ServiceDescription {
  title: string;
  description: string;
}

/** Démarrage commun d'un service : réglages HTTP, contrat OpenAPI, écoute sur PORT. */
export async function bootstrapService(appModule: Type<unknown>, service: ServiceDescription): Promise<void> {
  const app = await NestFactory.create(appModule);
  const config = app.get(ConfigService<BaseEnvironment, true>);

  const apiPrefix = config.get('API_PREFIX', { infer: true });
  configureApp(app, { apiPrefix });
  configureOpenApi(app, { apiPrefix, ...service, version: config.get('APP_VERSION', { infer: true }) });
  await app.listen(config.get('PORT', { infer: true }), '0.0.0.0');
}
