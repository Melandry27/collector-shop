import { afterAll, beforeAll, describe, it } from 'vitest';
import { Platform } from './support/platform.js';

describe('US-01 Se connecter en tant que vendeur', () => {
  let platform: Platform;

  beforeAll(async () => {
    platform = await Platform.start();
  });
  afterAll(() => platform?.stop());

  // La connexion elle-même (OIDC avec PKCE, identifiants invalides) relève de Keycloak : elle est vérifiée
  // par le test de charge publish-article.js et par le protocole docs/experimentation/keycloak.md.
  it('Un jeton vendeur donne accès à l’espace vendeur', async () => {
    const seller = await platform.user('seller');
    await platform.call('get', '/api/catalog/me/articles', seller).expect(200, []);
  });

  it('Jeton expiré', async () => {
    const seller = await platform.user('seller', { expiresIn: '-1m' });
    await platform.call('post', '/api/catalog/articles', seller).send({}).expect(401);
  });
});
