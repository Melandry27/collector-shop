/** États d'un article (docs/backlog/user-stories.md, section 2). */
export const ArticleStatus = {
  PendingReview: 'PENDING_REVIEW',
  Published: 'PUBLISHED',
  Refused: 'REFUSED',
  ManualReview: 'MANUAL_REVIEW',
} as const;

export type ArticleStatus = (typeof ArticleStatus)[keyof typeof ArticleStatus];

/** Motifs du contrôle automatique (refus ou revue manuelle). */
export const ControlReason = {
  MissingPhoto: 'MISSING_PHOTO',
  ContactInfoInDescription: 'CONTACT_INFO_IN_DESCRIPTION',
  AbnormalPrice: 'ABNORMAL_PRICE',
  PriceAboveCategoryMedian: 'PRICE_ABOVE_CATEGORY_MEDIAN',
} as const;

export type ControlReason = (typeof ControlReason)[keyof typeof ControlReason];
