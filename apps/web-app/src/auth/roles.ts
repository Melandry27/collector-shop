export const KNOWN_ROLES = ['buyer', 'seller', 'admin'] as const;
export type Role = (typeof KNOWN_ROLES)[number];

/**
 * Lit `realm_access.roles` dans le jeton d'accès Keycloak. Sert uniquement à adapter l'affichage :
 * la signature n'est pas vérifiée ici, l'autorisation est faite par les API.
 */
export function rolesFromAccessToken(token: string): Role[] {
  try {
    const payload = token.split('.')[1] ?? '';
    const json: unknown = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    const roles = (json as { realm_access?: { roles?: unknown } } | null)?.realm_access?.roles;
    if (!Array.isArray(roles)) return [];
    return KNOWN_ROLES.filter((role) => roles.includes(role));
  } catch {
    return [];
  }
}
