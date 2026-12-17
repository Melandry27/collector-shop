import { randomUUID } from 'node:crypto';
import type { ArticlePublieEvent, ArticleRefuseEvent } from '@collector/contracts';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ArticleStatus } from '../articles/article-status.js';
import { Article } from '../articles/article.entity.js';
import { OutboxEvent } from '../outbox/outbox-event.entity.js';
import { Shop } from '../shops/shop.entity.js';
import { createTestApp, newUser, type TestApp } from '../testing/test-app.js';

/**
 * Tests d'acceptation du contrôle automatique (US-02, US-03), sur l'API et la base réelles.
 * Chaque cas correspond à une règle de docs/backlog/user-stories.md, section 2.
 */
describe('contrôle automatique à la soumission (S3-03)', () => {
  const seller = newUser(['seller'], 'marie');
  let testApp: TestApp;
  let app: INestApplication;
  let token: string;

  const uploadedPhoto = (contentType = 'image/jpeg', sizeBytes = 400_000) => {
    const key = `photos/${seller.id}/${randomUUID()}.jpg`;
    testApp.photos.set(key, { contentType, sizeBytes });
    return key;
  };

  const submit = (overrides: Record<string, unknown> = {}) =>
    request(app.getHttpServer())
      .post('/api/catalog/articles')
      .auth(token, { type: 'bearer' })
      .send({
        title: 'Vinyle Pink Floyd The Wall 1979',
        description: 'Pressage original, pochette intacte, disque sans rayure.',
        categoryId: 'vinyles',
        priceCents: 6000,
        shippingCents: 800,
        photoKeys: [uploadedPhoto()],
        ...overrides,
      })
      .expect(201);

  const eventsOf = (articleId: string) =>
    testApp.dataSource.manager
      .createQueryBuilder(OutboxEvent, 'event')
      .where(`event.payload -> 'payload' ->> 'articleId' = :articleId`, { articleId })
      .getMany();

  beforeAll(async () => {
    testApp = await createTestApp();
    app = testApp.app;
    token = await testApp.tokenFor(seller);
  });

  afterAll(async () => {
    await testApp.close();
  });

  describe('article conforme', () => {
    it('est publié, visible dans le catalogue et produit l’événement article.publie', async () => {
      const res = await submit();
      expect(res.body).toEqual({ id: expect.any(String), status: 'PUBLISHED', reasons: [] });

      const article = await testApp.dataSource.manager.findOneByOrFail(Article, { id: res.body.id });
      expect(article.publishedAt).toBeInstanceOf(Date);
      await request(app.getHttpServer()).get(`/api/catalog/articles/${res.body.id}`).expect(200);

      const [event] = await eventsOf(res.body.id);
      expect(event.routingKey).toBe('article.publie');
      expect(event.publishedAt).toBeNull();
      expect(event.payload).toEqual<ArticlePublieEvent>({
        eventId: event.id,
        type: 'article.publie',
        version: 1,
        occurredAt: article.publishedAt!.toISOString(),
        payload: {
          articleId: article.id,
          shopId: article.shopId,
          sellerId: seller.id,
          categoryId: 'vinyles',
          title: 'Vinyle Pink Floyd The Wall 1979',
          priceCents: 6000,
          currency: 'EUR',
        },
      });
    });
  });

  describe('refus', () => {
    it.each([
      ['photo absente du bucket', { photoKeys: [`photos/${seller.id}/${randomUUID()}.jpg`] }, ['MISSING_PHOTO']],
      ['aucune photo', { photoKeys: [] }, ['MISSING_PHOTO']],
      ['e-mail dans la description', { description: 'Contactez-moi : marie.collec@gmail.com' }, ['CONTACT_INFO_IN_DESCRIPTION']],
      ['téléphone dans la description', { description: 'Disponible au 06 12 34 56 78 le soir.' }, ['CONTACT_INFO_IN_DESCRIPTION']],
      ['prix nul', { priceCents: 0 }, ['ABNORMAL_PRICE']],
      ['prix au-delà de 10 000 €', { priceCents: 1_000_001 }, ['ABNORMAL_PRICE']],
    ])('%s', async (_case, overrides, reasons) => {
      const res = await submit(overrides);
      expect(res.body).toMatchObject({ status: 'REFUSED', reasons });
    });

    it('refuse une photo dont le type stocké n’est pas accepté', async () => {
      const res = await submit({ photoKeys: [uploadedPhoto('image/gif')] });
      expect(res.body.reasons).toEqual(['MISSING_PHOTO']);
    });

    it('cumule les motifs, n’apparaît pas au catalogue et produit l’événement article.refuse', async () => {
      const res = await submit({ photoKeys: [], description: 'Écrire à vendeur@free.fr', priceCents: -5 });
      expect(res.body).toMatchObject({
        status: 'REFUSED',
        reasons: ['MISSING_PHOTO', 'CONTACT_INFO_IN_DESCRIPTION', 'ABNORMAL_PRICE'],
      });
      await request(app.getHttpServer()).get(`/api/catalog/articles/${res.body.id}`).expect(404);

      const [event] = await eventsOf(res.body.id);
      expect(event.routingKey).toBe('article.refuse');
      expect((event.payload as ArticleRefuseEvent).payload).toEqual({
        articleId: res.body.id,
        sellerId: seller.id,
        reasons: ['MISSING_PHOTO', 'CONTACT_INFO_IN_DESCRIPTION', 'ABNORMAL_PRICE'],
      });

      const mine = await request(app.getHttpServer())
        .get('/api/catalog/me/articles')
        .auth(token, { type: 'bearer' })
        .expect(200);
      expect(mine.body).toContainEqual(expect.objectContaining({ id: res.body.id, status: 'REFUSED' }));
    });

    it('accepte les bornes de prix incluses (0,01 € et 10 000 €)', async () => {
      expect((await submit({ priceCents: 1 })).body.status).toBe('PUBLISHED');
      expect((await submit({ priceCents: 1_000_000, categoryId: 'montres' })).body.status).toBe('PUBLISHED');
    });
  });

  describe('revue manuelle (prix > 10 × médiane de la catégorie)', () => {
    beforeEach(async () => {
      // Catalogue « figurines » : prix publiés 800, 900, 1000, 1100, 1200 centimes, médiane 1000.
      const manager = testApp.dataSource.manager;
      await manager.delete(Article, { categoryId: 'figurines' });
      const shop = await manager.save(manager.create(Shop, { sellerId: 'autre-vendeur', name: 'Boutique' }));
      for (const priceCents of [800, 900, 1000, 1100, 1200]) {
        await manager.save(
          manager.create(Article, {
            shopId: shop.id,
            sellerId: 'autre-vendeur',
            categoryId: 'figurines',
            title: 'Figurine',
            description: 'Figurine de collection.',
            priceCents,
            shippingCents: 500,
            currency: 'EUR',
            status: ArticleStatus.Published,
            reasons: [],
            publishedAt: new Date(),
          }),
        );
      }
    });

    it('place l’article en revue manuelle, sans événement', async () => {
      const res = await submit({ categoryId: 'figurines', priceCents: 10_001 });
      expect(res.body).toMatchObject({ status: 'MANUAL_REVIEW', reasons: ['PRICE_ABOVE_CATEGORY_MEDIAN'] });
      expect(await eventsOf(res.body.id)).toEqual([]);
      await request(app.getHttpServer()).get(`/api/catalog/articles/${res.body.id}`).expect(404);
    });

    it('publie à 10 fois la médiane exactement', async () => {
      expect((await submit({ categoryId: 'figurines', priceCents: 10_000 })).body.status).toBe('PUBLISHED');
    });

    it('ne s’applique pas sous 5 articles publiés dans la catégorie', async () => {
      await testApp.dataSource.manager.delete(Article, { categoryId: 'figurines', priceCents: 1200 });
      expect((await submit({ categoryId: 'figurines', priceCents: 900_000 })).body.status).toBe('PUBLISHED');
    });
  });

  describe('atomicité (pattern outbox, US-03)', () => {
    it('n’enregistre pas l’article si l’événement ne peut pas être écrit', async () => {
      const before = await testApp.dataSource.manager.count(Article);
      await testApp.dataSource.query('ALTER TABLE "outbox_event" RENAME TO "outbox_event_hors_service"');
      try {
        await request(app.getHttpServer())
          .post('/api/catalog/articles')
          .auth(token, { type: 'bearer' })
          .send({
            title: 'Article perdu',
            description: 'Cet article ne doit pas être enregistré.',
            categoryId: 'cartes',
            priceCents: 1000,
            shippingCents: 0,
            photoKeys: [uploadedPhoto()],
          })
          .expect(500);
      } finally {
        await testApp.dataSource.query('ALTER TABLE "outbox_event_hors_service" RENAME TO "outbox_event"');
      }
      expect(await testApp.dataSource.manager.count(Article)).toBe(before);
    });
  });

  it('expose les décisions et les motifs dans les métriques Prometheus', async () => {
    const res = await request(app.getHttpServer()).get('/metrics').expect(200);
    expect(res.text).toMatch(/catalog_article_control_total\{status="PUBLISHED",service="catalog-service"\} \d+/);
    expect(res.text).toMatch(/catalog_article_control_total\{status="REFUSED",service="catalog-service"\} \d+/);
    expect(res.text).toMatch(/catalog_article_control_reasons_total\{reason="ABNORMAL_PRICE",service="catalog-service"\} \d+/);
  });
});
