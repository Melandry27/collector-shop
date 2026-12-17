import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from './testing/test-app.js';

describe('notification-service (application)', () => {
  let testApp: TestApp;
  let app: INestApplication;

  beforeAll(async () => {
    testApp = await createTestApp();
    app = testApp.app;
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('répond prêt sur la sonde de readiness, hors préfixe, base de données comprise', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.info.database.status).toBe('up');
  });

  it('répond 503 sur la readiness quand PostgreSQL ne répond plus', async () => {
    const query = testApp.dataSource.query.bind(testApp.dataSource);
    testApp.dataSource.query = () => Promise.reject(new Error('connexion perdue'));
    try {
      const res = await request(app.getHttpServer()).get('/health').expect(503);
      expect(res.body.error.database.status).toBe('down');
    } finally {
      testApp.dataSource.query = query;
    }
  });

  it('répond sur la sonde de liveness', async () => {
    await request(app.getHttpServer()).get('/health/live').expect(200);
  });

  it('identifie le service et sa version à la racine du préfixe', async () => {
    const res = await request(app.getHttpServer()).get('/api/notifications').expect(200);
    expect(res.body).toEqual({ service: 'notification-service', version: 'dev' });
  });

  it('expose les métriques Prometheus avec le nom du service', async () => {
    await request(app.getHttpServer()).get('/api/notifications');
    const res = await request(app.getHttpServer()).get('/metrics').expect(200);
    expect(res.text).toContain('service="notification-service"');
    expect(res.text).toContain('http_request_duration_seconds_bucket');
  });
});
