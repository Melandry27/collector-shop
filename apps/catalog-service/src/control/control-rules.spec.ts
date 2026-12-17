import { describe, expect, it } from 'vitest';
import { containsContactInfo, evaluateArticle, isValidStoredPhoto, type ControlInput } from './control-rules.js';

const JPEG = { contentType: 'image/jpeg', sizeBytes: 300_000 };

const input = (overrides: Partial<ControlInput> = {}): ControlInput => ({
  priceCents: 4500,
  description: 'Carte en très bon état, conservée sous pochette.',
  photos: [JPEG],
  category: { publishedCount: 0, medianPriceCents: null },
  ...overrides,
});

describe('détection des coordonnées (CONTACT_INFO_IN_DESCRIPTION)', () => {
  it.each([
    'Écrivez-moi à jean.dupont@gmail.com',
    'contact : marie_92@orange.fr pour plus de photos',
    'mail jean @ free.fr',
    'Appelez le 06 12 34 56 78',
    'tel 0612345678',
    'tél. 06.12.34.56.78',
    'joignable au 01-23-45-67-89',
    'WhatsApp +33 6 12 34 56 78',
    'whatsapp +33612345678',
    'appel au 0033 6 12 34 56 78',
    'Numéro belge +32 470 12 34 56',
    'US: +1 415 555 0132',
  ])('détecte : %s', (text) => {
    expect(containsContactInfo(text)).toBe(true);
  });

  it.each([
    'Carte de 1998, édition limitée à 5 000 exemplaires',
    'Prix ferme : 1 250 €, frais de port 6,50 €',
    'Dimensions 21 x 29,7 cm, poids 350 g',
    'Numéro de série 12345678901234',
    'Lot de 2 cartes, note PSA 10/10',
    'Référence 0612345678901 du catalogue Yvert',
    'Montre Seiko 5 automatique, référence SNK809',
  ])('ne signale pas : %s', (text) => {
    expect(containsContactInfo(text)).toBe(false);
  });
});

describe('résistance aux descriptions piégées (ReDoS)', () => {
  it.each([
    ['caractères autorisés avant l’arobase', '%'.repeat(5000)],
    ['arobase suivie d’un domaine sans fin', `a@${'b'.repeat(4990)}`],
    ['chiffres sans fin', '1'.repeat(5000)],
    ['signes plus et chiffres', '+1'.repeat(2500)],
  ])('reste rapide : %s', (_case, text) => {
    const start = performance.now();
    containsContactInfo(text);
    expect(performance.now() - start).toBeLessThan(50);
  });
});

describe('validité d’une photo stockée', () => {
  it.each([
    ['absente du bucket', null, false],
    ['type non accepté', { contentType: 'image/gif', sizeBytes: 10 }, false],
    ['type inconnu', { contentType: undefined, sizeBytes: 10 }, false],
    ['taille au-delà de 5 Mo', { contentType: 'image/png', sizeBytes: 5 * 1024 * 1024 + 1 }, false],
    ['fichier vide', { contentType: 'image/png', sizeBytes: 0 }, false],
    ['taille inconnue', { contentType: 'image/png', sizeBytes: undefined }, false],
    ['5 Mo exactement', { contentType: 'image/webp', sizeBytes: 5 * 1024 * 1024 }, true],
  ])('%s', (_case, photo, expected) => {
    expect(isValidStoredPhoto(photo)).toBe(expected);
  });
});

describe('evaluateArticle', () => {
  it('publie un article conforme', () => {
    expect(evaluateArticle(input())).toEqual({ status: 'PUBLISHED', reasons: [] });
  });

  describe('prix (ABNORMAL_PRICE)', () => {
    it.each([
      [0, 'REFUSED'],
      [-100, 'REFUSED'],
      [1, 'PUBLISHED'],
      [1_000_000, 'PUBLISHED'],
      [1_000_001, 'REFUSED'],
    ])('%i centimes : %s', (priceCents, status) => {
      expect(evaluateArticle(input({ priceCents })).status).toBe(status);
    });
  });

  it('refuse un article sans photo (MISSING_PHOTO)', () => {
    expect(evaluateArticle(input({ photos: [] }))).toEqual({ status: 'REFUSED', reasons: ['MISSING_PHOTO'] });
  });

  it('refuse si une seule des photos est absente du stockage', () => {
    expect(evaluateArticle(input({ photos: [JPEG, null] })).reasons).toEqual(['MISSING_PHOTO']);
  });

  it('cumule tous les motifs de refus', () => {
    const decision = evaluateArticle(input({ photos: [], description: 'Appelez le 0612345678', priceCents: 0 }));
    expect(decision).toEqual({
      status: 'REFUSED',
      reasons: ['MISSING_PHOTO', 'CONTACT_INFO_IN_DESCRIPTION', 'ABNORMAL_PRICE'],
    });
  });

  describe('revue manuelle (PRICE_ABOVE_CATEGORY_MEDIAN)', () => {
    const category = { publishedCount: 5, medianPriceCents: 1000 };

    it('place en revue au-delà de 10 fois la médiane', () => {
      expect(evaluateArticle(input({ priceCents: 10_001, category }))).toEqual({
        status: 'MANUAL_REVIEW',
        reasons: ['PRICE_ABOVE_CATEGORY_MEDIAN'],
      });
    });

    it('publie à exactement 10 fois la médiane (strictement supérieur exigé)', () => {
      expect(evaluateArticle(input({ priceCents: 10_000, category })).status).toBe('PUBLISHED');
    });

    it('ne s’applique pas avec moins de 5 articles publiés dans la catégorie', () => {
      expect(evaluateArticle(input({ priceCents: 900_000, category: { ...category, publishedCount: 4 } })).status).toBe(
        'PUBLISHED',
      );
    });

    it('ne s’applique qu’après les règles de refus', () => {
      const decision = evaluateArticle(input({ priceCents: 1_000_001, category }));
      expect(decision).toEqual({ status: 'REFUSED', reasons: ['ABNORMAL_PRICE'] });
    });
  });
});
