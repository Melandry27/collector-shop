import { DynamicModule, InjectionToken, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import type { BaseEnvironment } from '../environment.js';
import { createRemoteJWKSet } from 'jose';
import { AUTH_OPTIONS, JWT_KEY_RESOLVER } from './auth.constants.js';
import { AuthGuard } from './auth.guard.js';
import { resolveJwksUri, type AuthModuleOptions } from './auth.options.js';
import { JwtVerifier } from './jwt-verifier.service.js';

export interface AuthModuleAsyncOptions {
  imports?: DynamicModule['imports'];
  inject?: InjectionToken[];
  useFactory: (...args: never[]) => AuthModuleOptions | Promise<AuthModuleOptions>;
}

/**
 * Authentification par jeton Keycloak (OIDC) pour les services NestJS.
 * Enregistre un guard global : toute route est protégée sauf celles marquées @Public().
 * Les clés publiques sont lues dans la JWKS du realm et mises en cache par `jose`.
 */
type OidcEnvironment = Pick<BaseEnvironment, 'OIDC_ISSUER' | 'OIDC_JWKS_URI'>;

@Module({})
export class AuthModule {
  /** Configuration lue dans les variables validées de BaseEnvironment (OIDC_ISSUER, OIDC_JWKS_URI). */
  static forRootFromConfig(): DynamicModule {
    return AuthModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<OidcEnvironment, true>) => ({
        issuer: config.get('OIDC_ISSUER', { infer: true }),
        jwksUri: config.get('OIDC_JWKS_URI', { infer: true }),
      }),
    });
  }

  static forRootAsync(options: AuthModuleAsyncOptions): DynamicModule {
    return {
      module: AuthModule,
      global: true,
      imports: options.imports ?? [],
      providers: [
        { provide: AUTH_OPTIONS, useFactory: options.useFactory, inject: options.inject ?? [] },
        {
          provide: JWT_KEY_RESOLVER,
          useFactory: (authOptions: AuthModuleOptions) =>
            createRemoteJWKSet(new URL(resolveJwksUri(authOptions)), {
              cooldownDuration: 30_000,
              cacheMaxAge: 10 * 60_000,
            }),
          inject: [AUTH_OPTIONS],
        },
        JwtVerifier,
        { provide: APP_GUARD, useClass: AuthGuard },
      ],
      exports: [JwtVerifier, AUTH_OPTIONS],
    };
  }
}
