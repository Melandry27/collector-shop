/** Contrat HTTP de catalog-service (/api/catalog) et notification-service (/api/notifications). */
export interface Category {
  id: string;
  name: string;
}

export interface ArticleSummary {
  id: string;
  title: string;
  categoryId: string;
  priceCents: number;
  shippingCents: number;
  currency: 'EUR';
  photoUrls: string[];
  publishedAt: string;
}

export interface ArticleDetail extends ArticleSummary {
  description: string;
}

export interface ArticlePage {
  items: ArticleSummary[];
  total: number;
}

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type PhotoType = (typeof PHOTO_TYPES)[number];
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_PHOTOS = 5;

export interface UploadTicket {
  photoKey: string;
  uploadUrl: string;
  method: 'PUT';
  headers: Record<string, string>;
  expiresAt: string;
}

export interface NewArticle {
  title: string;
  description: string;
  categoryId: string;
  priceCents: number;
  shippingCents: number;
  photoKeys: string[];
}

export type ReviewStatus = 'PUBLISHED' | 'REFUSED' | 'MANUAL_REVIEW';
export type ReasonCode =
  | 'MISSING_PHOTO'
  | 'CONTACT_INFO_IN_DESCRIPTION'
  | 'ABNORMAL_PRICE'
  | 'PRICE_ABOVE_CATEGORY_MEDIAN';

export interface ReviewResult {
  id: string;
  status: ReviewStatus;
  reasons: ReasonCode[];
}

export interface SellerArticle extends ReviewResult {
  title: string;
  priceCents: number;
  updatedAt: string;
}

/** Article complet pour son vendeur ; photoUrls suit l'ordre de photoKeys. */
export interface SellerArticleDetail extends SellerArticle {
  description: string;
  categoryId: string;
  shippingCents: number;
  photoKeys: string[];
  photoUrls: string[];
}

export interface Interests {
  categoryIds: string[];
}

export interface Notification {
  id: string;
  articleId: string;
  title: string;
  priceCents: number;
  createdAt: string;
  read: boolean;
}
