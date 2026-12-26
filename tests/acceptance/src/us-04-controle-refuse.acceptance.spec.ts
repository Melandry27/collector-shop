import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Platform, type User } from './support/platform.js';

describe('US-04 Le contrôle automatique refuse l’article avec un motif', () => {
  let platform: Platform;
  let seller: User;

  beforeAll(async () => {
    platform = await Platform.start();
    seller = await platform.user('seller');
  });
  afterAll(() => platform?.stop());

  it('Photo manquante', async () => {
    const article = await platform.submit(seller, { photoKeys: [] });
    expect(article).toMatchObject({ status: 'REFUSED', reasons: ['MISSING_PHOTO'] });
    const { routingKey, body } = await platform.eventFor(article.id);
    expect(routingKey).toBe('article.refuse');
    expect(body.payload.reasons).toEqual(['MISSING_PHOTO']);
    const { body: mine } = await platform.call('get', `/api/catalog/me/articles/${article.id}`, seller).expect(200);
    expect(mine.reasons).toEqual(['MISSING_PHOTO']);
  });

  it.each([
    ['Adresse e-mail dans la description', 'Bon état, contactez-moi sur jean.dupont@example.com'],
    ['Numéro de téléphone dans la description', 'Bon état, appelez le 06 12 34 56 78'],
  ])('%s', async (_scenario, description) => {
    expect(await platform.submit(seller, { description })).toMatchObject({
      status: 'REFUSED',
      reasons: ['CONTACT_INFO_IN_DESCRIPTION'],
    });
  });

  it('Photo référencée mais absente du stockage', async () => {
    // URL demandée, mais fichier jamais envoyé.
    const { body } = await platform.requestUploadUrl(seller);
    expect(await platform.submit(seller, { photoKeys: [body.photoKey] })).toMatchObject({
      status: 'REFUSED',
      reasons: ['MISSING_PHOTO'],
    });
  });

  it.each([
    ['0 €', 0, 'REFUSED', ['ABNORMAL_PRICE']],
    ['0,01 €', 1, 'PUBLISHED', []],
    ['10 000 €', 1_000_000, 'PUBLISHED', []],
    ['10 000,01 €', 1_000_001, 'REFUSED', ['ABNORMAL_PRICE']],
  ])('Bornes du prix : %s', async (_price, priceCents, status, reasons) => {
    expect(await platform.submit(seller, { priceCents, categoryId: 'montres' })).toMatchObject({ status, reasons });
  });

  it('Plusieurs motifs cumulés', async () => {
    const { id } = await platform.submit(seller, { photoKeys: [], priceCents: 0 });
    const { body } = await platform.eventFor(id);
    expect(body.payload.reasons).toEqual(['MISSING_PHOTO', 'ABNORMAL_PRICE']);
  });

  it('Aucune notification pour un article refusé', async () => {
    const buyer = await platform.user('buyer');
    await platform.setInterests(buyer, ['vinyles']).expect(200);
    const { id } = await platform.submit(seller, { categoryId: 'vinyles', photoKeys: [] });
    expect((await platform.eventFor(id)).routingKey).toBe('article.refuse');
    await platform.allEventsProcessed();
    expect(await platform.notifications(buyer)).toEqual([]);
  });

  it('Resoumission après correction', async () => {
    const buyer = await platform.user('buyer');
    await platform.setInterests(buyer, ['figurines']).expect(200);
    const { id } = await platform.submit(seller, { categoryId: 'figurines', photoKeys: [] });
    const { body } = await platform
      .call('put', `/api/catalog/me/articles/${id}`, seller)
      .send(await platform.article(seller, { categoryId: 'figurines', priceCents: 4000 }))
      .expect(200);
    expect(body).toEqual({ id, status: 'PUBLISHED', reasons: [] });
    await platform.allEventsProcessed();
    expect(await platform.notifications(buyer)).toMatchObject([{ articleId: id, priceCents: 4000 }]);
  });

  it('Seul un article refusé peut être resoumis', async () => {
    const { id } = await platform.submit(seller);
    await platform
      .call('put', `/api/catalog/me/articles/${id}`, seller)
      .send(await platform.article(seller))
      .expect(409);
  });
});
