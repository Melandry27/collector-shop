import { UserManager, WebStorageStateStore, type UserManagerSettings } from 'oidc-client-ts';
import type { AppConfig } from '../config';

export const CALLBACK_PATH = '/callback';

export function oidcSettings(config: AppConfig, origin: string): UserManagerSettings {
  const keycloak = new URL(config.keycloakUrl, origin).href.replace(/\/+$/, '');
  return {
    authority: `${keycloak}/realms/${encodeURIComponent(config.keycloakRealm)}`,
    client_id: config.keycloakClientId,
    redirect_uri: `${origin}${CALLBACK_PATH}`,
    post_logout_redirect_uri: `${origin}/`,
    // Authorization Code ; oidc-client-ts ajoute PKCE avec la méthode S256.
    response_type: 'code',
    disablePKCE: false,
    scope: 'openid profile',
    automaticSilentRenew: true,
    userStore: new WebStorageStateStore({ store: window.sessionStorage }),
  };
}

export function createUserManager(config: AppConfig, origin = window.location.origin): UserManager {
  return new UserManager(oidcSettings(config, origin));
}

/** N'accepte comme destination de retour qu'un chemin de l'application (pas de redirection ouverte). */
export function safeReturnTo(value: unknown, origin = window.location.origin): string {
  if (typeof value !== 'string' || !value.startsWith('/')) return '/';
  try {
    const url = new URL(value, origin);
    if (url.origin !== origin || url.pathname === CALLBACK_PATH) return '/';
    return url.pathname + url.search + url.hash;
  } catch {
    return '/';
  }
}
