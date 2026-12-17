import { ArticleStatus, ControlReason } from '../articles/article-status.js';
import { isAllowedContentType, PHOTO_RULES } from '../photos/photo-rules.js';
import type { StoredPhoto } from '../photos/photo-storage.service.js';

/** Seuils du contrôle automatique (docs/backlog/user-stories.md, section 2), validés le 20/11/2026. */
export const CONTROL_RULES = {
  /** Prix accepté : de 1 centime à 10 000 €, bornes incluses. */
  minPriceCents: 1,
  maxPriceCents: 1_000_000,
  /** Revue manuelle au-delà de ce multiple de la médiane des articles publiés de la catégorie. */
  medianMultiplier: 10,
  /** Nombre minimal d'articles publiés pour que la médiane de la catégorie soit significative. */
  minPublishedForMedian: 5,
} as const;

/**
 * Adresse e-mail, y compris avec espaces autour de l'arobase (« jean @ mail.fr »).
 * Les formes écrites en toutes lettres (« arobase ») ne sont pas détectées : limite documentée du POC.
 * Répétitions bornées (longueurs maximales de la RFC 5321) : le temps d'évaluation reste linéaire,
 * même sur une description piégée (ReDoS, alerte CodeQL js/polynomial-redos).
 */
const EMAIL = /[\p{L}\p{N}._%+-]{1,64}\s?@\s?[\p{L}\p{N}-]{1,63}(?:\.[\p{L}\p{N}-]{1,63}){0,8}\.\p{L}{2,24}/u;

/**
 * Numéros de téléphone :
 * - français : 0 puis 9 chiffres, ou +33 / 0033 puis 9 chiffres, avec ou sans séparateurs (espace, point, tiret) ;
 * - internationaux : + suivi de 8 à 15 chiffres, séparateurs autorisés.
 * Les bornes (?<!\d) et (?!\d) évitent les faux positifs dans des nombres plus longs (références, numéros de série).
 */
const FRENCH_PHONE = /(?<![\d+])(?:(?:\+|00)33[\s.-]?\(?0?\)?[\s.-]?|0)[1-9](?:[\s.-]?\d{2}){4}(?!\d)/;
const INTERNATIONAL_PHONE = /(?<!\d)\+(?:[\s.-]?\d){8,15}(?!\d)/;

export function containsContactInfo(text: string): boolean {
  return (text.includes('@') && EMAIL.test(text)) || FRENCH_PHONE.test(text) || INTERNATIONAL_PHONE.test(text);
}

/** Photo présente dans le bucket, d'un type accepté et de 5 Mo au plus. */
export function isValidStoredPhoto(photo: StoredPhoto | null): boolean {
  return (
    photo !== null &&
    photo.contentType !== undefined &&
    isAllowedContentType(photo.contentType) &&
    photo.sizeBytes !== undefined &&
    photo.sizeBytes > 0 &&
    photo.sizeBytes <= PHOTO_RULES.maxSizeBytes
  );
}

export interface ControlInput {
  priceCents: number;
  description: string;
  /** Métadonnées lues dans S3 pour chaque photo soumise (null si l'objet est absent). */
  photos: (StoredPhoto | null)[];
  /** Statistiques des articles publiés de la catégorie. */
  category: { publishedCount: number; medianPriceCents: number | null };
}

export interface ControlDecision {
  status: typeof ArticleStatus.Published | typeof ArticleStatus.Refused | typeof ArticleStatus.ManualReview;
  reasons: ControlReason[];
}

/**
 * Contrôle automatique d'un article soumis.
 * 1. Règles de refus, toutes évaluées : les motifs se cumulent.
 * 2. Seulement si aucun refus : revue manuelle si le prix dépasse 10 fois la médiane de la catégorie.
 */
export function evaluateArticle(input: ControlInput): ControlDecision {
  const reasons: ControlReason[] = [];

  if (input.photos.length === 0 || !input.photos.every(isValidStoredPhoto)) {
    reasons.push(ControlReason.MissingPhoto);
  }
  if (containsContactInfo(input.description)) {
    reasons.push(ControlReason.ContactInfoInDescription);
  }
  if (input.priceCents < CONTROL_RULES.minPriceCents || input.priceCents > CONTROL_RULES.maxPriceCents) {
    reasons.push(ControlReason.AbnormalPrice);
  }
  if (reasons.length > 0) {
    return { status: ArticleStatus.Refused, reasons };
  }

  const { publishedCount, medianPriceCents } = input.category;
  if (
    publishedCount >= CONTROL_RULES.minPublishedForMedian &&
    medianPriceCents !== null &&
    input.priceCents > CONTROL_RULES.medianMultiplier * medianPriceCents
  ) {
    return { status: ArticleStatus.ManualReview, reasons: [ControlReason.PriceAboveCategoryMedian] };
  }
  return { status: ArticleStatus.Published, reasons: [] };
}
