import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Platform, type User } from './support/platform.js';

describe('US-06 Paramétrer ses centres d’intérêt', () => {
  let platform: Platform;

  beforeAll(async () => {
    platform = await Platform.start();
  });
  afterAll(() => platform?.stop());

  const read = async (buyer: User) =>
    (await platform.call('get', '/api/notifications/me/interests', buyer).expect(200)).body.categoryIds;

  it('Enregistrer ses centres d’intérêt', async () => {
    const buyer = await platform.user('buyer');
    await platform.setInterests(buyer, ['monnaies', 'cartes']).expect(200);
    expect(await read(buyer)).toEqual(['cartes', 'monnaies']);
  });

  it('Identifiant de catégorie mal formé', async () => {
    await platform.setInterests(await platform.user('buyer'), ['Pas une catégorie !']).expect(400);
  });

  it('Modifier ses centres d’intérêt', async () => {
    const [seller, buyer] = [await platform.user('seller'), await platform.user('buyer')];
    await platform.setInterests(buyer, ['monnaies']).expect(200);
    await platform.setInterests(buyer, ['cartes']).expect(200);
    await platform.submit(seller, { categoryId: 'monnaies' });
    const { id } = await platform.submit(seller, { categoryId: 'cartes' });
    await platform.allEventsProcessed();
    expect(await platform.notifications(buyer)).toMatchObject([{ articleId: id }]);
  });

  it('Préférences propres à chaque acheteur', async () => {
    const [first, second] = [await platform.user('buyer'), await platform.user('buyer')];
    await platform.setInterests(first, ['montres']).expect(200);
    expect(await read(second)).toEqual([]);
  });
});
