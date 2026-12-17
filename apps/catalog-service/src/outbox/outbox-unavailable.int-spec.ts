import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, newUser, type TestApp } from '../testing/test-app.js';
import { OutboxEvent } from './outbox-event.entity.js';
import { OutboxRelay } from './outbox-relay.service.js';

const seller = newUser(['seller'], 'marie');

describe('RabbitMQ indisponible (US-03)', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    // Port fermé : le service démarre quand même et tente de se reconnecter en arrière-plan.
    testApp = await createTestApp({ RABBITMQ_URL: 'amqp://127.0.0.1:1' });
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('accepte la publication et conserve l’événement en attente dans l’outbox', async () => {
    const photoKey = `photos/${seller.id}/${randomUUID()}.jpg`;
    testApp.photos.set(photoKey, { contentType: 'image/jpeg', sizeBytes: 100_000 });
    const { body: article } = await request(testApp.app.getHttpServer())
      .post('/api/catalog/articles')
      .auth(await testApp.tokenFor(seller), { type: 'bearer' })
      .send({
        title: 'Montre Lip Mach 2000',
        description: 'Montre de 1975, fonctionne parfaitement.',
        categoryId: 'montres',
        priceCents: 35_000,
        shippingCents: 900,
        photoKeys: [photoKey],
      })
      .expect(201);
    expect(article.status).toBe('PUBLISHED');

    expect(await testApp.app.get(OutboxRelay).relayOnce()).toBe(0);
    const [event] = await testApp.dataSource.manager.find(OutboxEvent);
    expect(event).toMatchObject({ routingKey: 'article.publie', publishedAt: null });

    const metrics = await request(testApp.app.getHttpServer()).get('/metrics').expect(200);
    expect(metrics.text).toMatch(/catalog_outbox_pending_events\{service="catalog-service"\} 1/);
    expect(metrics.text).toMatch(/rabbitmq_connected\{service="catalog-service"\} 0/);
  });

  it('reste prêt (readiness) : une panne de RabbitMQ ne retire pas le service du trafic', async () => {
    await request(testApp.app.getHttpServer()).get('/health').expect(200);
  });
});
