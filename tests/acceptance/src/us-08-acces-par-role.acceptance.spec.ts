import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Platform, type User } from './support/platform.js';

describe('US-08 Accès refusé en 401 ou 403 selon le rôle', () => {
  let platform: Platform;
  const profiles: Record<string, User | undefined> = {};

  beforeAll(async () => {
    platform = await Platform.start();
    profiles['jeton expiré'] = await platform.user('seller', { expiresIn: '-1m' });
    profiles['jeton à signature falsifiée'] = await platform.user('seller', { forged: true });
    profiles.acheteur = await platform.user('buyer');
    profiles.vendeur = await platform.user('seller');
  });
  afterAll(() => platform?.stop());

  const ARTICLE_ID = '00000000-0000-4000-8000-000000000000';

  it.each([
    ['aucun jeton', 'post', '/api/catalog/articles', 401],
    ['jeton expiré', 'post', '/api/catalog/articles', 401],
    ['jeton à signature falsifiée', 'post', '/api/catalog/articles', 401],
    ['acheteur', 'post', '/api/catalog/articles', 403],
    ['vendeur', 'post', '/api/catalog/articles', 201],
    ['acheteur', 'post', '/api/catalog/photos/upload-urls', 403],
    ['vendeur', 'post', '/api/catalog/photos/upload-urls', 201],
    ['aucun jeton', 'get', '/api/catalog/articles', 200],
    ['acheteur', 'get', `/api/catalog/me/articles/${ARTICLE_ID}`, 403],
    ['vendeur', 'put', '/api/notifications/me/interests', 403],
    ['acheteur', 'put', '/api/notifications/me/interests', 200],
    ['aucun jeton', 'get', '/api/notifications/me/notifications', 401],
  ] as const)('Matrice d’accès : %s, %s %s → %i', async (profile, method, path, status) => {
    const bodies: Record<string, object> = {
      '/api/catalog/articles': await platform.article(profiles.vendeur!, { photoKeys: [] }),
      '/api/catalog/photos/upload-urls': { contentType: 'image/jpeg', sizeBytes: 1000 },
      '/api/notifications/me/interests': { categoryIds: ['cartes'] },
    };
    const call = platform.call(method, path, profiles[profile]);
    const response = await (method === 'get' ? call : call.send(bodies[path]));
    expect(response.status).toBe(status);

    // Réponses d'erreur sans fuite d'information.
    if (status === 401 || status === 403) {
      expect(Object.keys(response.body).sort()).toEqual(['error', 'message', 'statusCode']);
      expect(JSON.stringify(response.body)).not.toMatch(/node_modules|\\.js|jwt|JWS|signature/i);
    }
  });

  it('Un vendeur ne voit ni ne modifie l’article d’un autre vendeur', async () => {
    const { id } = await platform.submit(profiles.vendeur!, { photoKeys: [] });
    const other = await platform.user('seller');
    const path = `/api/catalog/me/articles/${id}`;
    const hidden = await platform.call('get', path, other).expect(404);
    const unknown = await platform.call('get', `/api/catalog/me/articles/${ARTICLE_ID}`, other).expect(404);
    expect(hidden.body).toEqual(unknown.body);
    await platform.call('put', path, other).send(await platform.article(other)).expect(404);
  });
});
