import { Inject, Injectable, Logger } from '@nestjs/common';
import { errors, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { AUTH_OPTIONS, JWT_KEY_RESOLVER } from './auth.constants.js';
import { toAuthenticatedUser, type AuthenticatedUser } from './authenticated-user.js';
import type { AuthModuleOptions } from './auth.options.js';

/** Raison d'un refus, journalisée sans le jeton lui-même. */
export class InvalidTokenError extends Error {}

/**
 * Vérifie un jeton d'accès Keycloak : signature RS256 avec la JWKS du realm, émetteur,
 * expiration et, si elle est configurée, audience.
 */
@Injectable()
export class JwtVerifier {
  private readonly logger = new Logger(JwtVerifier.name);

  constructor(
    @Inject(AUTH_OPTIONS) private readonly options: AuthModuleOptions,
    @Inject(JWT_KEY_RESOLVER) private readonly keys: JWTVerifyGetKey,
  ) {}

  async verify(token: string): Promise<AuthenticatedUser> {
    try {
      const { payload } = await jwtVerify(token, this.keys, {
        issuer: this.options.issuer,
        audience: this.options.audience,
        algorithms: ['RS256'],
        clockTolerance: this.options.clockToleranceSeconds ?? 5,
      });
      const user = toAuthenticatedUser(payload);
      if (!user.id) {
        throw new InvalidTokenError('claim sub absent');
      }
      return user;
    } catch (error) {
      const reason = error instanceof errors.JOSEError ? error.code : (error as Error).message;
      this.logger.debug(`Jeton refusé : ${reason}`);
      throw new InvalidTokenError(reason);
    }
  }
}
