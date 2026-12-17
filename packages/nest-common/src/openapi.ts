import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export interface OpenApiOptions {
  apiPrefix: string;
  title: string;
  description: string;
  version: string;
}

/**
 * Contrat OpenAPI publié par le service : interface Swagger sur /<préfixe>/docs, JSON sur /<préfixe>/docs-json.
 * Sous le préfixe de l'API, il est routé par l'ALB comme le reste du service.
 */
export function configureOpenApi(app: INestApplication, options: OpenApiOptions): void {
  const document = new DocumentBuilder()
    .setTitle(options.title)
    .setDescription(options.description)
    .setVersion(options.version)
    .addBearerAuth()
    .build();
  SwaggerModule.setup(`${options.apiPrefix}/docs`, app, () => SwaggerModule.createDocument(app, document));
}
