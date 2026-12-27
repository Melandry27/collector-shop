import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Platform, type User } from './support/platform.js';

describe('US-03 Le contrôle automatique accepte l’article', () => {
  let platform: Platform;
  let seller: User;

  beforeAll(async () => {
    platform = await Platform.start();
    seller = await platform.user('seller');
  });
  afterAll(() => platform?.stop());

  it('Article conforme accepté', async () => {
    const article = await platform.submit(seller, { title: 'Carte rare', priceCents: 4500 });
    expect(article).toMatchObject({ status: 'PUBLISHED', reasons: [] });

    const { routingKey, body } = await platform.eventFor(article.id);
    expect(routingKey).toBe('article.publie');
    expect(body.payload).toEqual({
      articleId: article.id,
      sellerId: seller.id,
      shopId: expect.any(String),
      categoryId: 'cartes',
      title: 'Carte rare',
      priceCents: 4500,
      currency: 'EUR',
    });
  });
});
