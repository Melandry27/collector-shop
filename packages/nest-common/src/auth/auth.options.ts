export interface AuthModuleOptions {
  /**
   * Émetteur attendu (claim `iss`) : URL publique du realm, telle que le navigateur la voit,
   * par exemple `https://<ALB>/auth/realms/collector`.
   */
  issuer: string;
  /**
   * URL de la JWKS. Dans le cluster, utiliser l'adresse interne de Keycloak
   * (le certificat auto-signé de l'ALB n'est pas reconnu par les pods).
   * Par défaut : `<issuer>/protocol/openid-connect/certs`.
   */
  jwksUri?: string;
  /** Audience attendue (claim `aud`), si elle est imposée. */
  audience?: string;
  /** Tolérance d'horloge en secondes pour `exp` et `nbf` (5 par défaut). */
  clockToleranceSeconds?: number;
}

export function resolveJwksUri(options: AuthModuleOptions): string {
  return options.jwksUri ?? `${options.issuer.replace(/\/$/, '')}/protocol/openid-connect/certs`;
}
