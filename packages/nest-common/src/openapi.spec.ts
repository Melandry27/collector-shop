import { Controller, Get, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { configureApp } from './configure-app.js';
import { configureOpenApi } from './openapi.js';

@Controller('items')
class ItemsController {
  @Get()
  list(): string[] {
    return [];
  }
}

describe('configureOpenApi', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ controllers: [ItemsController] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app, { apiPrefix: 'api/test' });
    configureOpenApi(app, { apiPrefix: 'api/test', title: 'Service de test', description: 'Contrat', version: 'abc123' });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('publie le contrat sous le préfixe de l’API, avec l’authentification Bearer', async () => {
    const res = await request(app.getHttpServer()).get('/api/test/docs-json').expect(200);
    expect(res.body.info).toMatchObject({ title: 'Service de test', version: 'abc123' });
    expect(Object.keys(res.body.paths)).toContain('/api/test/items');
    expect(res.body.components.securitySchemes.bearer).toMatchObject({ type: 'http', scheme: 'bearer' });
  });

  it('sert l’interface Swagger', async () => {
    await request(app.getHttpServer()).get('/api/test/docs').expect(200);
  });
});
