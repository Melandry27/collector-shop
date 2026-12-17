import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Shop } from '../shops/shop.entity.js';
import { createTestApp, newUser, type TestApp } from '../testing/test-app.js';
import { ArticlePhoto } from './article-photo.entity.js';
import { ArticleStatus } from './article-status.js';
import { Article } from './article.entity.js';
import { PriceHistory } from './price-history.entity.js';

const seller = newUser(['seller'], 'marie');
const otherSeller = newUser(['seller'], 'paul');
const buyer = newUser(['buyer'], 'lea');

const photoKey = (sellerId: string, ext = 'jpg') => `photos/${sellerId}/${randomUUID()}.${ext}`;

const validArticle = (overrides: Record<string, unknown> = {}) => ({
  title: 'Carte Dracaufeu édition 1',
  description: 'Carte en très bon état, conservée sous pochette depuis 1999.',
  categoryId: 'cartes',
  priceCents: 4500,
  shippingCents: 600,
  photoKeys: [photoKey(seller.id)],
  ...overrides,
});

describe('API du catalogue (S3-02)', () => {
  let testApp: TestApp;
  let app: INestApplication;
  let sellerToken: string;
  let otherSellerToken: string;
  let buyerToken: string;

  /** Article publié inséré directement : la publication automatique arrive avec le contrôle (S3-03). */
  const insertPublished = async (title: string, categoryId: string, publishedAt: Date) => {
    const manager = testApp.dataSource.manager;
    const shop = await manager.save(manager.create(Shop, { sellerId: otherSeller.id, name: 'Boutique de paul' }));
    return manager.save(
      manager.create(Article, {
        shopId: shop.id,
        sellerId: otherSeller.id,
        categoryId,
        title,
        description: 'Description suffisamment longue pour le test.',
        priceCents: 1200,
        shippingCents: 300,
        currency: 'EUR',
        status: ArticleStatus.Published,
        reasons: [],
        publishedAt,
        photos: [
          manager.create(ArticlePhoto, { objectKey: photoKey(otherSeller.id, 'png'), position: 1 }),
          manager.create(ArticlePhoto, { objectKey: photoKey(otherSeller.id), position: 0 }),
        ],
      }),
    );
  };

  /** Article conforme dont la photo a été envoyée dans le bucket (simulé). */
  const conformArticle = (overrides: Record<string, unknown> = {}) => {
    const article = validArticle(overrides);
    for (const key of article.photoKeys as string[]) {
      testApp.photos.set(key, { contentType: 'image/jpeg', sizeBytes: 250_000 });
    }
    return article;
  };

  beforeAll(async () => {
    testApp = await createTestApp();
    app = testApp.app;
    [sellerToken, otherSellerToken, buyerToken] = await Promise.all([
      testApp.tokenFor(seller),
      testApp.tokenFor(otherSeller),
      testApp.tokenFor(buyer),
    ]);
  });

  afterAll(async () => {
    await testApp.close();
  });

  describe('GET /categories', () => {
    it('liste les catégories créées par la migration, sans authentification', async () => {
      const res = await request(app.getHttpServer()).get('/api/catalog/categories').expect(200);
      expect(res.body).toHaveLength(7);
      expect(res.body).toContainEqual({ id: 'cartes', name: 'Cartes à collectionner' });
    });
  });

  describe('POST /photos/upload-urls', () => {
    const url = '/api/catalog/photos/upload-urls';

    it('exige un jeton (401) et le rôle vendeur (403)', async () => {
      await request(app.getHttpServer()).post(url).send({ contentType: 'image/jpeg', sizeBytes: 1000 }).expect(401);
      await request(app.getHttpServer())
        .post(url)
        .auth(buyerToken, { type: 'bearer' })
        .send({ contentType: 'image/jpeg', sizeBytes: 1000 })
        .expect(403);
    });

    it.each([
      ['type non accepté', { contentType: 'image/gif', sizeBytes: 1000 }],
      ['taille au-delà de 5 Mo', { contentType: 'image/png', sizeBytes: 5 * 1024 * 1024 + 1 }],
      ['taille nulle', { contentType: 'image/png', sizeBytes: 0 }],
      ['champ inattendu', { contentType: 'image/png', sizeBytes: 10, bucket: 'autre' }],
    ])('refuse une demande hors règles (400) : %s', async (_case, body) => {
      const res = await request(app.getHttpServer()).post(url).auth(sellerToken, { type: 'bearer' }).send(body).expect(400);
      expect(Array.isArray(res.body.message)).toBe(true);
    });

    it('délivre une URL pré-signée dont la clé appartient au vendeur', async () => {
      const res = await request(app.getHttpServer())
        .post(url)
        .auth(sellerToken, { type: 'bearer' })
        .send({ contentType: 'image/webp', sizeBytes: 5 * 1024 * 1024 })
        .expect(201);
      expect(res.body.photoKey).toMatch(new RegExp(`^photos/${seller.id}/[0-9a-f-]{36}\\.webp$`));
      expect(res.body.method).toBe('PUT');
      expect(res.body.headers).toEqual({ 'Content-Type': 'image/webp' });
      expect(new URL(res.body.uploadUrl).searchParams.get('X-Amz-SignedHeaders')).toBe('content-length;content-type;host');
    });
  });

  describe('POST /articles', () => {
    const url = '/api/catalog/articles';

    it('exige un jeton (401) et le rôle vendeur (403)', async () => {
      await request(app.getHttpServer()).post(url).send(validArticle()).expect(401);
      await request(app.getHttpServer()).post(url).auth(buyerToken, { type: 'bearer' }).send(validArticle()).expect(403);
    });

    it('enregistre l’article contrôlé, avec sa boutique et son historique de prix', async () => {
      const res = await request(app.getHttpServer())
        .post(url)
        .auth(sellerToken, { type: 'bearer' })
        .send(conformArticle({ title: '  Titre avec espaces  ' }))
        .expect(201);
      expect(res.body).toEqual({ id: expect.any(String), status: 'PUBLISHED', reasons: [] });

      const manager = testApp.dataSource.manager;
      const article = await manager.findOneOrFail(Article, { where: { id: res.body.id }, relations: { photos: true } });
      expect(article.title).toBe('Titre avec espaces');
      expect(article.sellerId).toBe(seller.id);
      expect(article.photos).toHaveLength(1);
      const shop = await manager.findOneByOrFail(Shop, { id: article.shopId });
      expect(shop).toMatchObject({ sellerId: seller.id, name: 'Boutique de marie' });
      expect(await manager.findBy(PriceHistory, { articleId: article.id })).toMatchObject([{ priceCents: 4500 }]);
    });

    it('réutilise la boutique existante du vendeur', async () => {
      await request(app.getHttpServer()).post(url).auth(sellerToken, { type: 'bearer' }).send(conformArticle()).expect(201);
      expect(await testApp.dataSource.manager.countBy(Shop, { sellerId: seller.id })).toBe(1);
    });

    it('accepte une soumission sans photo : le contrôle la refuse (MISSING_PHOTO), sans erreur 400', async () => {
      const res = await request(app.getHttpServer())
        .post(url)
        .auth(sellerToken, { type: 'bearer' })
        .send(validArticle({ photoKeys: [] }))
        .expect(201);
      expect(res.body).toMatchObject({ status: 'REFUSED', reasons: ['MISSING_PHOTO'] });
    });

    it.each([
      ['catégorie inconnue', { categoryId: 'voitures' }, 'categoryId : catégorie inconnue'],
      ['photo d’un autre vendeur', { photoKeys: [photoKey(otherSeller.id)] }, 'photoKeys : photo non délivrée à ce vendeur'],
      ['plus de 5 photos', { photoKeys: Array.from({ length: 6 }, () => photoKey(seller.id)) }, undefined],
      ['référence de photo forgée', { photoKeys: ['../../etc/passwd'] }, 'photoKeys : référence de photo invalide'],
      ['prix décimal', { priceCents: 45.5 }, undefined],
      ['titre trop court', { title: 'ab' }, undefined],
      ['champ inattendu', { status: 'PUBLISHED' }, 'property status should not exist'],
    ])('refuse une requête invalide (400) : %s', async (_case, overrides, message) => {
      const res = await request(app.getHttpServer())
        .post(url)
        .auth(sellerToken, { type: 'bearer' })
        .send(validArticle(overrides))
        .expect(400);
      if (message) {
        expect(res.body.message).toContain(message);
      }
    });

    it('refuse une photo déjà rattachée à un article (400)', async () => {
      const key = photoKey(seller.id);
      await request(app.getHttpServer())
        .post(url)
        .auth(sellerToken, { type: 'bearer' })
        .send(validArticle({ photoKeys: [key] }))
        .expect(201);
      const res = await request(app.getHttpServer())
        .post(url)
        .auth(sellerToken, { type: 'bearer' })
        .send(validArticle({ photoKeys: [key] }))
        .expect(400);
      expect(res.body.message).toContain('photoKeys : photo déjà rattachée à un article');
    });
  });

  describe('GET /me/articles', () => {
    it('liste les articles du vendeur connecté uniquement', async () => {
      const mine = await request(app.getHttpServer())
        .get('/api/catalog/me/articles')
        .auth(sellerToken, { type: 'bearer' })
        .expect(200);
      expect(mine.body.length).toBeGreaterThan(0);
      expect(mine.body).toContainEqual({
        id: expect.any(String),
        title: expect.any(String),
        status: 'REFUSED',
        reasons: ['MISSING_PHOTO'],
        priceCents: 4500,
        updatedAt: expect.any(String),
      });

      const others = await request(app.getHttpServer())
        .get('/api/catalog/me/articles')
        .auth(otherSellerToken, { type: 'bearer' })
        .expect(200);
      expect(others.body.map((a: { id: string }) => a.id)).not.toContain(mine.body[0].id);
    });

    it('est réservé aux vendeurs (403)', async () => {
      await request(app.getHttpServer()).get('/api/catalog/me/articles').auth(buyerToken, { type: 'bearer' }).expect(403);
    });
  });

  describe('catalogue public', () => {
    let older: Article;
    let newer: Article;

    beforeAll(async () => {
      older = await insertPublished('Pièce de 2 francs 1979', 'monnaies', new Date('2026-12-01T10:00:00Z'));
      newer = await insertPublished('Timbre Marianne 1945', 'timbres', new Date('2026-12-10T10:00:00Z'));
    });

    it('ne liste que les articles publiés, les plus récents d’abord, sans données du vendeur', async () => {
      const res = await request(app.getHttpServer()).get('/api/catalog/articles?categoryId=timbres').expect(200);
      expect(res.body.total).toBe(1);
      expect(res.body.items.map((a: { id: string }) => a.id)).toEqual([newer.id]);
      const [item] = res.body.items;
      expect(Object.keys(item).sort()).toEqual(
        ['categoryId', 'currency', 'id', 'photoUrls', 'priceCents', 'publishedAt', 'shippingCents', 'title'].sort(),
      );
      expect(item.publishedAt).toBe('2026-12-10T10:00:00.000Z');
      // Photos dans l'ordre d'affichage, servies par des URL de lecture signées.
      expect(item.photoUrls).toHaveLength(2);
      expect(item.photoUrls[0]).toContain('.jpg?');
      expect(item.photoUrls[0]).toContain('X-Amz-Signature=');
    });

    it('filtre par catégorie et pagine', async () => {
      const byCategory = await request(app.getHttpServer()).get('/api/catalog/articles?categoryId=monnaies').expect(200);
      expect(byCategory.body).toMatchObject({ total: 1, items: [{ id: older.id }] });

      // Ordre : publiés en S3-02 (maintenant), puis timbres (10/12), puis monnaies (01/12).
      const all = await request(app.getHttpServer()).get('/api/catalog/articles?pageSize=50').expect(200);
      const ids = all.body.items.map((a: { id: string }) => a.id);
      expect(ids.slice(-2)).toEqual([newer.id, older.id]);
      const last = await request(app.getHttpServer())
        .get(`/api/catalog/articles?page=${all.body.total}&pageSize=1`)
        .expect(200);
      expect(last.body).toMatchObject({ total: all.body.total, items: [{ id: older.id }] });
    });

    it.each(['page=0', 'pageSize=51', 'page=abc'])('refuse une pagination invalide (400) : %s', async (query) => {
      await request(app.getHttpServer()).get(`/api/catalog/articles?${query}`).expect(400);
    });

    it('renvoie le détail d’un article publié avec sa description', async () => {
      const res = await request(app.getHttpServer()).get(`/api/catalog/articles/${newer.id}`).expect(200);
      expect(res.body).toMatchObject({ id: newer.id, title: 'Timbre Marianne 1945', description: expect.any(String) });
      expect(res.body.sellerId).toBeUndefined();
      expect(res.body.shopId).toBeUndefined();
    });

    it('répond 404 pour un article non publié, inexistant ou un identifiant mal formé', async () => {
      const [refused] = await testApp.dataSource.manager.findBy(Article, { status: ArticleStatus.Refused });
      await request(app.getHttpServer()).get(`/api/catalog/articles/${refused.id}`).expect(404);
      await request(app.getHttpServer()).get(`/api/catalog/articles/${randomUUID()}`).expect(404);
      await request(app.getHttpServer()).get('/api/catalog/articles/pas-un-uuid').expect(404);
    });
  });
});
