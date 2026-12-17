import { randomUUID } from 'node:crypto';
import { RabbitMqClient } from '@collector/nest-common';
import { connect, type ChannelModel, type ConsumeMessage } from 'amqplib';
import request from 'supertest';
import { IsNull } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it, inject, vi } from 'vitest';
import { createTestApp, newUser, type TestApp } from '../testing/test-app.js';
import { OutboxEvent } from './outbox-event.entity.js';
import { OutboxRelay } from './outbox-relay.service.js';

const seller = newUser(['seller'], 'marie');

const submitArticle = async (testApp: TestApp, overrides: Record<string, unknown> = {}) => {
  const photoKey = `photos/${seller.id}/${randomUUID()}.jpg`;
  testApp.photos.set(photoKey, { contentType: 'image/jpeg', sizeBytes: 100_000 });
  const res = await request(testApp.app.getHttpServer())
    .post('/api/catalog/articles')
    .auth(await testApp.tokenFor(seller), { type: 'bearer' })
    .send({
      title: 'Montre Lip Mach 2000',
      description: 'Montre de 1975, fonctionne parfaitement, bracelet d’origine.',
      categoryId: 'montres',
      priceCents: 35_000,
      shippingCents: 900,
      photoKeys: [photoKey],
      ...overrides,
    })
    .expect(201);
  return res.body as { id: string; status: string };
};

describe('relais de l’outbox vers RabbitMQ (S3-04)', () => {
  let testApp: TestApp;
  let relay: OutboxRelay;
  let observer: ChannelModel;
  const received: ConsumeMessage[] = [];

  beforeAll(async () => {
    testApp = await createTestApp();
    relay = testApp.app.get(OutboxRelay);
    const client = testApp.app.get(RabbitMqClient);
    await vi.waitFor(() => expect(client.isConnected).toBe(true), { timeout: 10_000 });

    // File d'observation liée à tous les événements de l'exchange de ce test.
    observer = await connect(inject('testRabbitMqUrl'));
    const channel = await observer.createChannel();
    const { queue } = await channel.assertQueue('', { exclusive: true });
    await channel.bindQueue(queue, testApp.exchange, 'article.*');
    await channel.consume(queue, (message) => message && received.push(message), { noAck: true });
  });

  afterAll(async () => {
    await observer.close();
    await testApp.close();
  });

  it('publie les événements en attente, dans l’ordre, et les marque publiés', async () => {
    const published = await submitArticle(testApp);
    const refused = await submitArticle(testApp, { priceCents: 0 });

    expect(await relay.relayOnce()).toBe(2);
    await vi.waitFor(() => expect(received).toHaveLength(2));

    const events = await testApp.dataSource.manager.find(OutboxEvent, { order: { createdAt: 'ASC' } });
    expect(events.every((event) => event.publishedAt instanceof Date)).toBe(true);

    const [first, second] = received;
    expect(first.fields.routingKey).toBe('article.publie');
    expect(first.properties).toMatchObject({
      messageId: events[0].id,
      contentType: 'application/json',
      deliveryMode: 2,
      type: 'article.publie',
    });
    expect(JSON.parse(first.content.toString())).toEqual(events[0].payload);
    expect(JSON.parse(first.content.toString()).payload.articleId).toBe(published.id);

    expect(second.fields.routingKey).toBe('article.refuse');
    expect(JSON.parse(second.content.toString()).payload).toMatchObject({
      articleId: refused.id,
      reasons: ['ABNORMAL_PRICE'],
    });
  });

  it('ne republie pas un événement déjà publié', async () => {
    expect(await relay.relayOnce()).toBe(0);
  });

  it('retente un événement dont la publication a échoué, sans perdre l’ordre', async () => {
    const client = testApp.app.get(RabbitMqClient);
    const publish = vi.spyOn(client, 'publish').mockRejectedValueOnce(new Error('canal fermé'));
    const article = await submitArticle(testApp);

    expect(await relay.relayOnce()).toBe(0);
    const pending = await testApp.dataSource.manager.findOneByOrFail(OutboxEvent, { publishedAt: IsNull() });
    expect(pending.attempts).toBe(1);

    expect(await relay.relayOnce()).toBe(1);
    await vi.waitFor(() => expect(received).toHaveLength(3));
    expect(JSON.parse(received[2].content.toString()).payload.articleId).toBe(article.id);
    publish.mockRestore();
  });

  it('expose le relais dans les métriques', async () => {
    const res = await request(testApp.app.getHttpServer()).get('/metrics').expect(200);
    expect(res.text).toMatch(/catalog_outbox_published_total\{service="catalog-service"\} 3/);
    expect(res.text).toMatch(/catalog_outbox_pending_events\{service="catalog-service"\} 0/);
    expect(res.text).toMatch(/rabbitmq_connected\{service="catalog-service"\} 1/);
  });
});
