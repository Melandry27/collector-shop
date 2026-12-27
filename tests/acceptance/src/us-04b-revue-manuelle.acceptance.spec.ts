import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Platform, type User } from './support/platform.js';

describe('US-04b Un prix inhabituel déclenche une revue manuelle', () => {
  let platform: Platform;
  let seller: User;

  beforeAll(async () => {
    platform = await Platform.start();
    seller = await platform.user('seller');
    // Contexte : 5 articles « Cartes » publiés, prix médian de 50 €.
    for (const priceCents of [3000, 4000, 5000, 6000, 7000]) {
      expect((await platform.submit(seller, { priceCents })).status).toBe('PUBLISHED');
    }
  });
  afterAll(() => platform?.stop());

  it('Prix au-delà de 10 fois la médiane', async () => {
    const article = await platform.submit(seller, { priceCents: 50_001 });
    expect(article).toMatchObject({ status: 'MANUAL_REVIEW', reasons: ['PRICE_ABOVE_CATEGORY_MEDIAN'] });
    await platform.allEventsProcessed();
    expect(platform.events.filter(({ body }) => body.payload.articleId === article.id)).toEqual([]);
    const { body } = await platform.call('get', `/api/catalog/me/articles/${article.id}`, seller).expect(200);
    expect(body.status).toBe('MANUAL_REVIEW');
  });

  it('Catégorie sans historique suffisant', async () => {
    for (const priceCents of [1000, 2000]) await platform.submit(seller, { categoryId: 'monnaies', priceCents });
    const article = await platform.submit(seller, { categoryId: 'monnaies', priceCents: 900_000 });
    expect(article.status).toBe('PUBLISHED');
  });

  it('Un motif de refus l’emporte sur la revue manuelle', async () => {
    expect(await platform.submit(seller, { priceCents: 90_000, photoKeys: [] })).toMatchObject({
      status: 'REFUSED',
      reasons: ['MISSING_PHOTO'],
    });
  });

  // En dernier : cet article publié modifie la médiane de la catégorie.
  it('Prix égal à 10 fois la médiane', async () => {
    expect((await platform.submit(seller, { priceCents: 50_000 })).status).toBe('PUBLISHED');
  });
});
