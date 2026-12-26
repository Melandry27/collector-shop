import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { JPEG, Platform, type User } from './support/platform.js';

describe('US-02 Publier un article', () => {
  let platform: Platform;
  let seller: User;

  beforeAll(async () => {
    platform = await Platform.start();
    seller = await platform.user('seller');
  });
  afterAll(() => platform?.stop());

  it('Envoi d’une photo', async () => {
    const { status, body } = await platform.requestUploadUrl(seller);
    expect(status).toBe(201);
    expect(body.photoKey).toMatch(new RegExp(`^photos/${seller.id}/.+\\.jpg$`));
    expect(Date.parse(body.expiresAt)).toBeGreaterThan(Date.now());

    const upload = await fetch(body.uploadUrl, { method: 'PUT', headers: body.headers, body: JPEG });
    expect(upload.status).toBe(200);
    // Stockée : le contrôle automatique la retrouve dans le bucket, et l'acheteur peut la lire.
    const { id, status: articleStatus } = await platform.submit(seller, { photoKeys: [body.photoKey] });
    expect(articleStatus).toBe('PUBLISHED');
    const { body: article } = await platform.call('get', `/api/catalog/articles/${id}`).expect(200);
    const photo = await fetch(article.photoUrls[0]);
    expect(Buffer.from(await photo.arrayBuffer()).equals(JPEG)).toBe(true);
  });

  it('Type de fichier refusé', async () => {
    const { status, body } = await platform.requestUploadUrl(seller, 'application/pdf');
    expect(status).toBe(400);
    expect(body).not.toHaveProperty('uploadUrl');
  });

  it('Photo trop volumineuse', async () => {
    const { status } = await platform.requestUploadUrl(seller, 'image/jpeg', 6 * 1024 * 1024);
    expect(status).toBe(400);
  });

  it('Trop de photos', async () => {
    const photoKeys = Array.from({ length: 6 }, () => `photos/${seller.id}/${randomUUID()}.jpg`);
    await platform
      .call('post', '/api/catalog/articles', seller)
      .send(await platform.article(seller, { photoKeys }))
      .expect(400);
  });

  it('Soumission d’un article complet', async () => {
    const { id } = await platform.submit(seller, { title: 'Pièce de 5 francs Semeuse' });
    const { body } = await platform.call('get', '/api/catalog/me/articles', seller).expect(200);
    expect(body).toContainEqual(expect.objectContaining({ id, title: 'Pièce de 5 francs Semeuse', status: 'PUBLISHED' }));
  });

  it('Champs obligatoires manquants', async () => {
    const other = await platform.user('seller');
    // undefined : champ absent du JSON envoyé.
    const incomplete = { ...(await platform.article(other)), title: undefined, categoryId: undefined };
    const { body } = await platform.call('post', '/api/catalog/articles', other).send(incomplete).expect(400);
    expect(body.message.join()).toMatch(/title/);
    expect(body.message.join()).toMatch(/categoryId/);
    await platform.call('get', '/api/catalog/me/articles', other).expect(200, []);
  });

  it('Frais de port négatifs', async () => {
    await platform
      .call('post', '/api/catalog/articles', seller)
      .send(await platform.article(seller, { shippingCents: -1 }))
      .expect(400);
  });
});
