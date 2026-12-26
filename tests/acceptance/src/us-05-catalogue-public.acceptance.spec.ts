import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Platform, type User } from './support/platform.js';

describe('US-05 Consulter le catalogue sans compte', () => {
  let platform: Platform;
  let seller: User;

  beforeAll(async () => {
    platform = await Platform.start();
    seller = await platform.user('seller');
  });
  afterAll(() => platform?.stop());

  it('Catalogue vide', async () => {
    await platform.call('get', '/api/catalog/articles').expect(200, { items: [], total: 0 });
  });

  it('Liste publique des articles publiés', async () => {
    const published = [
      await platform.submit(seller, { title: 'Carte 1' }),
      await platform.submit(seller, { title: 'Carte 2' }),
      await platform.submit(seller, { title: 'Pièce 1', categoryId: 'monnaies' }),
    ];
    await platform.submit(seller, { photoKeys: [] });
    await platform.submit(seller, { priceCents: 0 });

    const response = await platform.call('get', '/api/catalog/articles').expect(200);
    expect(response.body.total).toBe(3);
    expect(response.body.items.map((item: { id: string }) => item.id).sort()).toEqual(published.map(({ id }) => id).sort());
    for (const item of response.body.items) {
      expect(Object.keys(item)).not.toEqual(expect.arrayContaining(['sellerId']));
      expect(item).not.toHaveProperty('shopId');
    }
  });

  it('Filtrer par catégorie', async () => {
    const { body } = await platform.call('get', '/api/catalog/articles?categoryId=cartes').expect(200);
    expect(body.total).toBe(2);
    expect(new Set(body.items.map((item: { categoryId: string }) => item.categoryId))).toEqual(new Set(['cartes']));
  });

  it('Détail d’un article non publié', async () => {
    const { id } = await platform.submit(seller, { photoKeys: [] });
    await platform.call('get', `/api/catalog/articles/${id}`).expect(404);
  });
});
