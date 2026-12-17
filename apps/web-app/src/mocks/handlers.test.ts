import { setupServer } from 'msw/node';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHandlers, createMockDb } from './handlers';

const server = setupServer(...createHandlers(createMockDb()));
const base = 'http://mock.test';
const auth = { Authorization: 'Bearer test' };
const post = (description: string, priceCents: number) =>
  fetch(`${base}/api/catalog/articles`, {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ title: 't', description, categoryId: 'coins', priceCents, shippingCents: 0, photoKeys: ['k'] }),
  }).then((response) => response.json());

describe('API simulées', () => {
  beforeAll(() => server.listen());
  afterAll(() => server.close());

  it('sert le catalogue public, filtré et sans description dans la liste', async () => {
    const page = await (await fetch(`${base}/api/catalog/articles?categoryId=coins`)).json();
    expect(page.total).toBe(1);
    expect(page.items[0]).not.toHaveProperty('description');
    expect((await fetch(`${base}/api/catalog/articles/a1`)).status).toBe(200);
    expect((await fetch(`${base}/api/catalog/articles/inconnu`)).status).toBe(404);
    expect((await fetch(`${base}/api/catalog/categories`)).status).toBe(200);
  });

  it.each([
    ['/api/catalog/me/articles', 'GET'],
    ['/api/catalog/photos/upload-urls', 'POST'],
    ['/api/catalog/articles', 'POST'],
    ['/api/notifications/me/interests', 'GET'],
    ['/api/notifications/me/interests', 'PUT'],
    ['/api/notifications/me/notifications', 'GET'],
    ['/api/notifications/me/notifications/n1/read', 'POST'],
  ])('répond 401 sans jeton : %s %s', async (path, method) => {
    expect((await fetch(base + path, { method })).status).toBe(401);
  });

  it.each([
    ['Argent', 4500, 'PUBLISHED'],
    ['écrire à a@b.fr', 4500, 'REFUSED'],
    ['Argent', 0, 'REFUSED'],
    ['Argent', 620000, 'MANUAL_REVIEW'],
  ])('contrôle « %s » à %i centimes -> %s', async (description, price, status) => {
    expect((await post(description, price)).status).toBe(status);
  });

  it('délivre une URL d’envoi utilisable', async () => {
    const ticket = await (await fetch(`${base}/api/catalog/photos/upload-urls`, { method: 'POST', headers: auth })).json();
    expect((await fetch(ticket.uploadUrl, { method: 'PUT', body: 'x' })).status).toBe(200);
  });

  it('gère centres d’intérêt et notifications', async () => {
    const interests = `${base}/api/notifications/me/interests`;
    await fetch(interests, { method: 'PUT', headers: auth, body: JSON.stringify({ categoryIds: ['coins'] }) });
    expect(await (await fetch(interests, { headers: auth })).json()).toEqual({ categoryIds: ['coins'] });
    expect((await fetch(`${base}/api/notifications/me/notifications/n1/read`, { method: 'POST', headers: auth })).status).toBe(204);
    const list = await (await fetch(`${base}/api/notifications/me/notifications`, { headers: auth })).json();
    expect(list.every((item: { read: boolean }) => item.read)).toBe(true);
    expect((await fetch(`${base}/api/catalog/me/articles`, { headers: auth })).status).toBe(200);
  });
});
