import 'reflect-metadata';
import { Controller, Get, INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey, type JWK } from 'jose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuthModule } from './auth.module.js';
import { AUTH_OPTIONS, JWT_KEY_RESOLVER, Role } from './auth.constants.js';
import { CurrentUser, Public, Roles } from './auth.decorators.js';
import { extractBearerToken } from './auth.guard.js';
import type { AuthenticatedUser } from './authenticated-user.js';

const ISSUER = 'https://alb.example/auth/realms/collector';

@Controller()
class TestController {
  @Public()
  @Get('public')
  publicRoute(): { ok: true } {
    return { ok: true };
  }

  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser): AuthenticatedUser {
    return user;
  }

  @Roles(Role.Seller)
  @Get('seller-only')
  sellerOnly(): { ok: true } {
    return { ok: true };
  }
}

describe('AuthModule (jetons Keycloak)', () => {
  let app: INestApplication;
  let privateKey: CryptoKey;
  let otherPrivateKey: CryptoKey;

  const sign = (claims: Record<string, unknown>, options: { key?: CryptoKey; issuer?: string; expiresIn?: string } = {}) =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
      .setSubject('user-123')
      .setIssuer(options.issuer ?? ISSUER)
      .setIssuedAt()
      .setExpirationTime(options.expiresIn ?? '5m')
      .sign(options.key ?? privateKey);

  beforeAll(async () => {
    const pair = await generateKeyPair('RS256');
    privateKey = pair.privateKey;
    otherPrivateKey = (await generateKeyPair('RS256')).privateKey;
    const jwk: JWK = { ...(await exportJWK(pair.publicKey)), kid: 'test-key', alg: 'RS256', use: 'sig' };

    const moduleRef = await Test.createTestingModule({
      imports: [AuthModule.forRootAsync({ useFactory: () => ({ issuer: ISSUER }) })],
      controllers: [TestController],
    })
      .overrideProvider(JWT_KEY_RESOLVER)
      .useValue(createLocalJWKSet({ keys: [jwk] }))
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('laisse passer une route publique sans jeton', async () => {
    await request(app.getHttpServer()).get('/public').expect(200);
  });

  it('laisse passer une route publique même avec un jeton invalide', async () => {
    await request(app.getHttpServer()).get('/public').set('Authorization', 'Bearer abc').expect(200);
  });

  it('répond 401 sans jeton sur une route protégée', async () => {
    const res = await request(app.getHttpServer()).get('/me').expect(401);
    expect(res.body.message).toBe('Authentification requise');
  });

  it('répond 401 si la signature ne correspond pas à la JWKS', async () => {
    const token = await sign({ realm_access: { roles: ['seller'] } }, { key: otherPrivateKey });
    await request(app.getHttpServer()).get('/me').set('Authorization', `Bearer ${token}`).expect(401);
  });

  it("répond 401 si l'émetteur n'est pas le realm attendu", async () => {
    const token = await sign({}, { issuer: 'https://pirate.example/realms/collector' });
    await request(app.getHttpServer()).get('/me').set('Authorization', `Bearer ${token}`).expect(401);
  });

  it('répond 401 si le jeton est expiré (US-01)', async () => {
    const token = await sign({}, { expiresIn: '-10m' });
    const res = await request(app.getHttpServer()).get('/me').set('Authorization', `Bearer ${token}`).expect(401);
    expect(res.body.message).toBe('Jeton invalide ou expiré');
  });

  it("extrait l'utilisateur et ses rôles d'un jeton valide", async () => {
    const token = await sign({ preferred_username: 'demo-seller', realm_access: { roles: ['seller', 'default-roles-collector'] } });
    const res = await request(app.getHttpServer()).get('/me').set('Authorization', `Bearer ${token}`).expect(200);
    expect(res.body).toEqual({ id: 'user-123', username: 'demo-seller', roles: ['seller', 'default-roles-collector'] });
  });

  it('répond 403 si le rôle requis manque (US-08)', async () => {
    const token = await sign({ realm_access: { roles: ['buyer'] } });
    const res = await request(app.getHttpServer()).get('/seller-only').set('Authorization', `Bearer ${token}`).expect(403);
    expect(res.body.message).toBe('Droits insuffisants');
  });

  it('autorise le rôle requis', async () => {
    const token = await sign({ realm_access: { roles: ['seller'] } });
    await request(app.getHttpServer()).get('/seller-only').set('Authorization', `Bearer ${token}`).expect(200);
  });

  it('répond 403 à un jeton sans rôle sur une route qui en exige un', async () => {
    const token = await sign({});
    await request(app.getHttpServer()).get('/seller-only').set('Authorization', `Bearer ${token}`).expect(403);
  });
});

describe('extractBearerToken', () => {
  it.each([
    ['Bearer abc.def.ghi', 'abc.def.ghi'],
    ['bearer xyz', 'xyz'],
    ['Basic abc', undefined],
    ['Bearer', undefined],
    [undefined, undefined],
  ])('%s → %s', (header, expected) => {
    expect(extractBearerToken(header)).toBe(expected);
  });
});

describe('AuthModule.forRootFromConfig', () => {
  it('lit l’émetteur et la JWKS dans la configuration validée', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          ignoreEnvVars: true,
          load: [() => ({ OIDC_ISSUER: ISSUER, OIDC_JWKS_URI: 'http://keycloak:8080/realms/collector/certs' })],
        }),
        AuthModule.forRootFromConfig(),
      ],
    }).compile();
    expect(moduleRef.get(AUTH_OPTIONS)).toEqual({
      issuer: ISSUER,
      jwksUri: 'http://keycloak:8080/realms/collector/certs',
    });
    await moduleRef.close();
  });
});
