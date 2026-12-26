import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Platform, type User } from './support/platform.js';

describe('US-07 Recevoir une notification à la publication d’un article correspondant', () => {
  let platform: Platform;
  let seller: User;

  beforeAll(async () => {
    platform = await Platform.start();
    seller = await platform.user('seller');
  });
  afterAll(() => platform?.stop());

  const buyerInterestedIn = async (categoryId: string) => {
    const buyer = await platform.user('buyer');
    await platform.setInterests(buyer, [categoryId]).expect(200);
    return buyer;
  };

  it('Notification d’un acheteur intéressé', async () => {
    const buyer = await buyerInterestedIn('cartes');
    const { id } = await platform.submit(seller, { title: 'Carte dédicacée', priceCents: 12_000 });
    await platform.allEventsProcessed();
    expect(await platform.notifications(buyer)).toMatchObject([
      { articleId: id, title: 'Carte dédicacée', priceCents: 12_000, read: false },
    ]);
  });

  it('Acheteur intéressé par une autre catégorie', async () => {
    const buyer = await buyerInterestedIn('monnaies');
    await platform.submit(seller, { categoryId: 'cartes' });
    await platform.allEventsProcessed();
    expect(await platform.notifications(buyer)).toEqual([]);
  });

  it('Livraison en double du même événement', async () => {
    const buyer = await buyerInterestedIn('vinyles');
    const { id } = await platform.submit(seller, { categoryId: 'vinyles' });
    const { routingKey, body } = await platform.eventFor(id);
    platform.publish(routingKey, body);
    await platform.allEventsProcessed();
    expect(await platform.notifications(buyer)).toHaveLength(1);
  });

  it('Consultation de ses notifications', async () => {
    const [buyer, other] = [await buyerInterestedIn('figurines'), await platform.user('buyer')];
    const first = await platform.submit(seller, { categoryId: 'figurines', title: 'Figurine 1' });
    await platform.eventFor(first.id);
    await platform.allEventsProcessed();
    await platform.submit(seller, { categoryId: 'figurines', title: 'Figurine 2' });
    await platform.allEventsProcessed();
    expect((await platform.notifications(buyer)).map(({ title }) => title)).toEqual(['Figurine 2', 'Figurine 1']);
    expect(await platform.notifications(other)).toEqual([]);
  });

  it('Événement invalide', async () => {
    const buyer = await buyerInterestedIn('montres');
    platform.publish('article.publie', { type: 'article.publie', payload: { categoryId: 'montres' } });
    await vi.waitFor(async () => expect(await platform.deadLetters()).toBe(1), { timeout: 10_000 });
    expect(await platform.notifications(buyer)).toEqual([]);
  });
});
