/** Rôles métier du realm Keycloak « collector » (realm_access.roles). */
export const Role = {
  Buyer: 'buyer',
  Seller: 'seller',
  Admin: 'admin',
} as const;

export type Role = (typeof Role)[keyof typeof Role];

export const IS_PUBLIC_KEY = 'collector:isPublic';
export const ROLES_KEY = 'collector:roles';

/** Jeton d'injection des options du module d'authentification. */
export const AUTH_OPTIONS = Symbol('AUTH_OPTIONS');

/** Jeton d'injection de la source des clés publiques (JWKS). Remplaçable dans les tests. */
export const JWT_KEY_RESOLVER = Symbol('JWT_KEY_RESOLVER');
