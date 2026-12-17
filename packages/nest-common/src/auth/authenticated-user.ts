import type { JWTPayload } from 'jose';

/** Utilisateur authentifié, construit à partir d'un jeton d'accès Keycloak vérifié. */
export interface AuthenticatedUser {
  /** Identifiant stable de l'utilisateur dans Keycloak (claim `sub`). */
  id: string;
  /** Nom d'utilisateur (claim `preferred_username`), pour l'affichage uniquement. */
  username: string;
  /** Rôles du realm (claim `realm_access.roles`). */
  roles: string[];
}

interface KeycloakClaims extends JWTPayload {
  preferred_username?: string;
  realm_access?: { roles?: unknown };
}

export function toAuthenticatedUser(payload: JWTPayload): AuthenticatedUser {
  const claims = payload as KeycloakClaims;
  const roles = Array.isArray(claims.realm_access?.roles)
    ? claims.realm_access.roles.filter((role): role is string => typeof role === 'string')
    : [];
  return {
    id: claims.sub ?? '',
    username: claims.preferred_username ?? '',
    roles,
  };
}
