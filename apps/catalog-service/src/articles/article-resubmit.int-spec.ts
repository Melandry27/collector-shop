import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OutboxEvent } from '../outbox/outbox-event.entity.js';
import { createTestApp, newUser, type TestApp } from '../testing/test-app.js';
import { ArticlePhoto } from './article-photo.entity.js';
import { PriceHistory } from './price-history.entity.js';

/** Correction et nouvelle soumission d'un article refusé (cycle de vie, backlog section 2). */
describe('correction d’un article refusé', () => {
  const seller = newUser(['seller'], 'marie');
  const other = newUser(['seller'], 'paul');
  let testApp: TestApp;
  let app: INestApplication;
  let token: string;
  let otherToken: string;

  const uploadedPhoto = () => {
    const key = `photos/${seller.id}/${randomUUID()}.jpg`;
    testApp.photos.set(key, { contentType: 'image/jpeg', sizeBytes: 200_000 });
    return key;
  };

  const body = (overrides: Record<string, unknown> = {}) => ({
    title: 'Pièce de 5 francs Semeuse 1960',
    description: 'Pièce en argent, bel état, appelez le 06 12 34 56 78.',
    categoryId: 'monnaies',
    priceCents: 2500,
    shippingCents: 300,
    photoKeys: [uploadedPhoto()],
    ...overrides,
  });

  const mine = (path = '') => `/api/catalog/me/articles${path}`;

  beforeAll(async () => {
    testApp = await createTestApp();
    app = testApp.app;
    token = await testApp.tokenFor(seller);
    otherToken = await testApp.tokenFor(other);
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('préremplit le formulaire de correction avec l’article complet et ses motifs', async () => {
    const first = body();
    const { body: refused } = await request(app.getHttpServer())
      .post('/api/catalog/articles')
      .auth(token, { type: 'bearer' })
      .send(first)
      .expect(201);
    expect(refused).toMatchObject({ status: 'REFUSED', reasons: ['CONTACT_INFO_IN_DESCRIPTION'] });

    const res = await request(app.getHttpServer()).get(mine(`/${refused.id}`)).auth(token, { type: 'bearer' }).expect(200);
    expect(res.body).toEqual({
      id: refused.id,
      title: first.title,
      description: first.description,
      categoryId: 'monnaies',
      priceCents: 2500,
      shippingCents: 300,
      photoKeys: first.photoKeys,
      photoUrls: [expect.stringContaining(first.photoKeys[0]!)],
      status: 'REFUSED',
      reasons: ['CONTACT_INFO_IN_DESCRIPTION'],
      updatedAt: expect.any(String),
    });
  });

  it('rejoue le contrôle après correction : l’article est publié, avec son événement', async () => {
    const original = body();
    const { body: refused } = await request(app.getHttpServer())
      .post('/api/catalog/articles')
      .auth(token, { type: 'bearer' })
      .send(original)
      .expect(201);

    // Photo remplacée, description corrigée, nouveau prix.
    const newPhoto = uploadedPhoto();
    const res = await request(app.getHttpServer())
      .put(mine(`/${refused.id}`))
      .auth(token, { type: 'bearer' })
      .send({ ...original, description: 'Pièce en argent, bel état, sans rayure.', priceCents: 2200, photoKeys: [newPhoto] })
      .expect(200);
    expect(res.body).toEqual({ id: refused.id, status: 'PUBLISHED', reasons: [] });
    // Nouvelle photo rattachée ; l'ancienne redevient « en attente » et sera supprimée par le cycle de vie.
    expect(testApp.photoTagUpdates.at(-1)).toEqual({ attached: [newPhoto], detached: original.photoKeys });

    await request(app.getHttpServer()).get(`/api/catalog/articles/${refused.id}`).expect(200);
    const manager = testApp.dataSource.manager;
    expect(await manager.find(ArticlePhoto, { where: { articleId: refused.id } })).toMatchObject([{ objectKey: newPhoto }]);
    const prices = await manager.find(PriceHistory, { where: { articleId: refused.id }, order: { recordedAt: 'ASC' } });
    expect(prices.map((price) => price.priceCents)).toEqual([2500, 2200]);

    const events = await manager
      .createQueryBuilder(OutboxEvent, 'event')
      .where(`event.payload -> 'payload' ->> 'articleId' = :id`, { id: refused.id })
      .orderBy('event.createdAt', 'ASC')
      .getMany();
    expect(events.map((event) => event.routingKey)).toEqual(['article.refuse', 'article.publie']);
  });

  it('peut être refusé de nouveau, avec les nouveaux motifs', async () => {
    const original = body();
    const { body: refused } = await request(app.getHttpServer())
      .post('/api/catalog/articles')
      .auth(token, { type: 'bearer' })
      .send(original)
      .expect(201);
    const res = await request(app.getHttpServer())
      .put(mine(`/${refused.id}`))
      .auth(token, { type: 'bearer' })
      .send({ ...original, description: 'Pièce en argent, bel état.', priceCents: 0, photoKeys: [] })
      .expect(200);
    expect(res.body).toMatchObject({ status: 'REFUSED', reasons: ['MISSING_PHOTO', 'ABNORMAL_PRICE'] });
  });

  it('refuse de modifier un article qui n’est pas refusé (409)', async () => {
    const { body: published } = await request(app.getHttpServer())
      .post('/api/catalog/articles')
      .auth(token, { type: 'bearer' })
      .send(body({ description: 'Pièce en argent, très bel état.' }))
      .expect(201);
    expect(published.status).toBe('PUBLISHED');
    await request(app.getHttpServer())
      .put(mine(`/${published.id}`))
      .auth(token, { type: 'bearer' })
      .send(body({ description: 'Nouvelle description sans coordonnées.' }))
      .expect(409);
  });

  it('cache l’article d’un autre vendeur (404) et exige le rôle vendeur', async () => {
    const { body: refused } = await request(app.getHttpServer())
      .post('/api/catalog/articles')
      .auth(token, { type: 'bearer' })
      .send(body())
      .expect(201);
    await request(app.getHttpServer()).get(mine(`/${refused.id}`)).auth(otherToken, { type: 'bearer' }).expect(404);
    await request(app.getHttpServer())
      .put(mine(`/${refused.id}`))
      .auth(otherToken, { type: 'bearer' })
      .send({ ...body(), photoKeys: [] })
      .expect(404);
    await request(app.getHttpServer()).get(mine(`/${randomUUID()}`)).auth(token, { type: 'bearer' }).expect(404);
    await request(app.getHttpServer()).get(mine('/pas-un-uuid')).auth(token, { type: 'bearer' }).expect(404);

    const buyer = await testApp.tokenFor(newUser(['buyer']));
    await request(app.getHttpServer()).get(mine(`/${refused.id}`)).auth(buyer, { type: 'bearer' }).expect(403);
  });
});
