import { InvalidMessageError } from '@collector/nest-common';
import { describe, expect, it } from 'vitest';
import { parseArticlePublie } from './article-publie.parser.js';

const valid = () => ({
  eventId: '0f3c5c1e-1111-4222-8333-444455556666',
  type: 'article.publie',
  version: 1,
  occurredAt: '2026-12-17T10:00:00.000Z',
  payload: {
    articleId: '1e2d3c4b-5a69-4788-9a0b-c1d2e3f40516',
    shopId: '2b6f3a10-6a7e-4c55-9d43-0d1b8c6a2f11',
    sellerId: 'f6b1a8d2-0c7e-4a35-8d0e-6c2b9a1f3e47',
    categoryId: 'cartes',
    title: 'Carte Dracaufeu',
    priceCents: 4500,
    currency: 'EUR',
  },
});

describe('parseArticlePublie (contrat article.publie v1)', () => {
  it('accepte un événement conforme', () => {
    expect(parseArticlePublie(valid())).toEqual(valid());
  });

  it.each([
    ['corps qui n’est pas un objet', 'texte'],
    ['tableau', []],
    ['enveloppe sans payload', { ...valid(), payload: undefined }],
    ['autre type d’événement', { ...valid(), type: 'article.refuse' }],
    ['version inconnue', { ...valid(), version: 2 }],
    ['eventId qui n’est pas un UUID', { ...valid(), eventId: '42' }],
    ['date invalide', { ...valid(), occurredAt: 'hier' }],
    ['prix décimal', { ...valid(), payload: { ...valid().payload, priceCents: 45.5 } }],
    ['devise inattendue', { ...valid(), payload: { ...valid().payload, currency: 'USD' } }],
    ['catégorie absente', { ...valid(), payload: { ...valid().payload, categoryId: '' } }],
    ['titre trop long', { ...valid(), payload: { ...valid().payload, title: 'x'.repeat(121) } }],
  ])('rejette vers la file des messages morts : %s', (_case, body) => {
    expect(() => parseArticlePublie(body)).toThrow(InvalidMessageError);
  });
});
