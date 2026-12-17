/** Règles des photos (docs/backlog/user-stories.md, section 2 ; ADR-0005). */
export const PHOTO_RULES = {
  maxPhotosPerArticle: 5,
  maxSizeBytes: 5 * 1024 * 1024,
  contentTypes: {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  },
} as const;

export type PhotoContentType = keyof typeof PHOTO_RULES.contentTypes;

export const PHOTO_CONTENT_TYPES = Object.keys(PHOTO_RULES.contentTypes) as PhotoContentType[];

export function isAllowedContentType(contentType: string): contentType is PhotoContentType {
  return Object.hasOwn(PHOTO_RULES.contentTypes, contentType);
}

/** Clé d'objet générée par le serveur : le préfixe identifie le vendeur propriétaire. */
export const PHOTO_KEY_PATTERN = /^photos\/[A-Za-z0-9-]{1,64}\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

export function buildPhotoKey(sellerId: string, id: string, contentType: PhotoContentType): string {
  return `photos/${sellerId}/${id}.${PHOTO_RULES.contentTypes[contentType]}`;
}

/** Vrai si la clé a été délivrée à ce vendeur (empêche de réutiliser la photo d'un autre). */
export function isPhotoKeyOwnedBy(key: string, sellerId: string): boolean {
  return PHOTO_KEY_PATTERN.test(key) && key.startsWith(`photos/${sellerId}/`);
}
