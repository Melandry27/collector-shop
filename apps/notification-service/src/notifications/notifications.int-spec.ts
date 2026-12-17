import { randomUUID } from 'node:crypto';
import type { ArticlePublieEvent } from '@collector/contracts';
import { RabbitMqClient } from '@collector/nest-common';
import type { INestApplication } from '@nestjs/common';
import { connect, type ChannelModel } from 'amqplib';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import { ARTICLE_PUBLIE_QUEUE, ArticlePublieConsumer } from '../events/article-publie.consumer.js';
import { ProcessedEvent } from '../events/processed-event.entity.js';
import { createTestApp, newUser, type TestApp } from '../testing/test-app.js';
import { Notification } from './notification.entity.js';

const fan = newUser(['buyer'], 'lea');
const otherFan = newUser(['buyer'], 'hugo');
const notInterested = newUser(['buyer'], 'nina');
const seller = newUser(['buyer', 'seller'], 'marie');

const articlePublie = (categoryId: string, overrides: Partial<ArticlePublieEvent['payload']> = {}): ArticlePublieEvent => ({
  eventId: randomUUID(),
  type: 'article.publie',
  version: 1,
  occurredAt: new Date().toISOString(),
  payload: {
    articleId: randomUUID(),
    shopId: randomUUID(),
    sellerId: seller.id,
    categoryId,
    title: 'Vinyle Daft Punk Discovery 2001',
    priceCents: 7500,
    currency: 'EUR',
    ...overrides,
  },
});

describe('notification des acheteurs intéressés (S3-04)', () => {
  let testApp: TestApp;
  let app: INestApplication;
  let publisher: ChannelModel;
  const tokens: Record<string, string> = {};

  const setInterests = (user: { id: string }, categoryIds: string[]) =>
    request(app.getHttpServer())
      .put('/api/notifications/me/interests')
      .auth(tokens[user.id], { type: 'bearer' })
      .send({ categoryIds })
      .expect(200);

  const notificationsOf = (user: { id: string }) =>
    request(app.getHttpServer())
      .get('/api/notifications/me/notifications')
      .auth(tokens[user.id], { type: 'bearer' })
      .expect(200)
      .then((res) => res.body as { id: string; articleId: string; read: boolean }[]);

  /** Publication sur l'exchange, comme le relais de l'outbox de catalog-service. */
  const publish = async (event: unknown, messageId: string = randomUUID()) => {
    const channel = await publisher.createConfirmChannel();
    channel.publish(testApp.exchange, 'article.publie', Buffer.from(JSON.stringify(event)), {
      persistent: true,
      messageId,
      contentType: 'application/json',
    });
    await channel.waitForConfirms();
    await channel.close();
  };

  beforeAll(async () => {
    testApp = await createTestApp();
    app = testApp.app;
    for (const user of [fan, otherFan, notInterested, seller]) {
      tokens[user.id] = await testApp.tokenFor(user);
    }
    const client = app.get(RabbitMqClient);
    await vi.waitFor(() => expect(client.isConnected).toBe(true), { timeout: 10_000 });
    publisher = await connect(inject('testRabbitMqUrl'));
  });

  afterAll(async () => {
    await publisher.close();
    await testApp.close();
  });

  describe('centres d’intérêt', () => {
    it('sont vides par défaut puis remplacés par PUT', async () => {
      const empty = await request(app.getHttpServer())
        .get('/api/notifications/me/interests')
        .auth(tokens[fan.id], { type: 'bearer' })
        .expect(200);
      expect(empty.body).toEqual({ categoryIds: [] });

      await setInterests(fan, ['vinyles', 'cartes']);
      const res = await setInterests(fan, ['vinyles', 'montres']);
      expect(res.body).toEqual({ categoryIds: ['montres', 'vinyles'] });

      const stored = await request(app.getHttpServer())
        .get('/api/notifications/me/interests')
        .auth(tokens[fan.id], { type: 'bearer' })
        .expect(200);
      expect(stored.body).toEqual({ categoryIds: ['montres', 'vinyles'] });
    });

    it.each([
      ['identifiant invalide', { categoryIds: ['Vinyles !'] }],
      ['doublon', { categoryIds: ['cartes', 'cartes'] }],
      ['plus de 20 catégories', { categoryIds: Array.from({ length: 21 }, (_, i) => `c${i}`) }],
      ['champ inattendu', { categoryIds: [], userId: 'autre' }],
    ])('refusent une requête invalide (400) : %s', async (_case, body) => {
      await request(app.getHttpServer())
        .put('/api/notifications/me/interests')
        .auth(tokens[fan.id], { type: 'bearer' })
        .send(body)
        .expect(400);
    });

    it('sont réservés aux acheteurs (401 sans jeton, 403 sans le rôle)', async () => {
      await request(app.getHttpServer()).get('/api/notifications/me/interests').expect(401);
      const sellerOnly = await testApp.tokenFor(newUser(['seller']));
      await request(app.getHttpServer())
        .get('/api/notifications/me/interests')
        .auth(sellerOnly, { type: 'bearer' })
        .expect(403);
    });
  });

  describe('consommation de article.publie', () => {
    it('notifie les acheteurs intéressés par la catégorie, sauf le vendeur', async () => {
      await setInterests(otherFan, ['vinyles']);
      await setInterests(notInterested, ['timbres']);
      await setInterests(seller, ['vinyles']);

      const event = articlePublie('vinyles');
      await publish(event, event.eventId);

      await vi.waitFor(async () => expect(await notificationsOf(fan)).toHaveLength(1), { timeout: 5000 });
      const [notification] = await notificationsOf(fan);
      expect(notification).toEqual({
        id: expect.any(String),
        articleId: event.payload.articleId,
        title: 'Vinyle Daft Punk Discovery 2001',
        priceCents: 7500,
        createdAt: expect.any(String),
        read: false,
      });
      expect(await notificationsOf(otherFan)).toHaveLength(1);
      expect(await notificationsOf(notInterested)).toEqual([]);
      expect(await notificationsOf(seller)).toEqual([]);
    });

    it('est idempotente : un événement rejoué ne crée aucune notification de plus', async () => {
      const event = articlePublie('montres');
      const consumer = app.get(ArticlePublieConsumer);
      expect(await consumer.handle(event)).toEqual({ duplicate: false, notified: 1 });
      expect(await consumer.handle(event)).toEqual({ duplicate: true, notified: 0 });

      // Même résultat par RabbitMQ (livraison au moins une fois).
      await publish(event, event.eventId);
      await vi.waitFor(async () => {
        const metrics = await request(app.getHttpServer()).get('/metrics');
        expect(metrics.text).toMatch(/notification_events_total\{result="duplicate",service="notification-service"\} 2/);
      });
      expect(await testApp.dataSource.manager.countBy(Notification, { articleId: event.payload.articleId })).toBe(1);
    });

    it('envoie un message non conforme dans la file des messages morts, sans le traiter', async () => {
      await publish({ type: 'article.publie', version: 1, payload: { title: 'incomplet' } });
      const observer = await publisher.createChannel();
      await vi.waitFor(
        async () => expect((await observer.checkQueue(`${testApp.exchange}.${ARTICLE_PUBLIE_QUEUE}.dead-letter`)).messageCount).toBe(1),
        { timeout: 5000 },
      );
      await observer.close();
      expect(await testApp.dataSource.manager.count(ProcessedEvent)).toBe(2);
    });
  });

  describe('notifications de l’acheteur', () => {
    it('se marquent comme lues', async () => {
      const [notification] = await notificationsOf(fan);
      await request(app.getHttpServer())
        .post(`/api/notifications/me/notifications/${notification.id}/read`)
        .auth(tokens[fan.id], { type: 'bearer' })
        .expect(204);
      expect((await notificationsOf(fan)).find((n) => n.id === notification.id)?.read).toBe(true);
    });

    it('répondent 404 pour la notification d’un autre acheteur ou un identifiant invalide', async () => {
      const [notification] = await notificationsOf(fan);
      await request(app.getHttpServer())
        .post(`/api/notifications/me/notifications/${notification.id}/read`)
        .auth(tokens[otherFan.id], { type: 'bearer' })
        .expect(404);
      await request(app.getHttpServer())
        .post('/api/notifications/me/notifications/pas-un-uuid/read')
        .auth(tokens[fan.id], { type: 'bearer' })
        .expect(404);
    });

    it('exposent les métriques du consommateur', async () => {
      const res = await request(app.getHttpServer()).get('/metrics').expect(200);
      expect(res.text).toMatch(/notification_events_total\{result="processed",service="notification-service"\} 2/);
      expect(res.text).toMatch(/notification_events_total\{result="invalid",service="notification-service"\} 1/);
      expect(res.text).toMatch(/notification_created_total\{service="notification-service"\} 3/);
      expect(res.text).toMatch(/rabbitmq_connected\{service="notification-service"\} 1/);
    });
  });
});
