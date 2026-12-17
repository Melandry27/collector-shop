import { Global, Module, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HealthModule } from './health.module.js';

const database = { isInitialized: true, options: { type: 'postgres' }, query: (): Promise<unknown> => Promise.resolve([1]) };

@Global()
@Module({ providers: [{ provide: getDataSourceToken(), useValue: database }], exports: [getDataSourceToken()] })
class FakeDatabaseModule {}

describe('HealthModule', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [FakeDatabaseModule, HealthModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('répond prêt quand PostgreSQL répond', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body.info.database.status).toBe('up');
  });

  it('répond 503 quand PostgreSQL ne répond plus, sans toucher à la liveness', async () => {
    const query = database.query;
    database.query = () => Promise.reject(new Error('connexion perdue'));
    try {
      await request(app.getHttpServer()).get('/health').expect(503);
      await request(app.getHttpServer()).get('/health/live').expect(200);
    } finally {
      database.query = query;
    }
  });
});
