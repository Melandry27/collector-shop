import { describe, expect, it } from 'vitest';
import { defaultConfig } from '../config';
import { createUserManager, oidcSettings, safeReturnTo } from './oidc';

describe('oidcSettings', () => {
  it('résout l’URL Keycloak relative sur l’origine de la page', () => {
    const settings = oidcSettings(defaultConfig, 'https://alb.example');
    expect(settings.authority).toBe('https://alb.example/auth/realms/collector');
    expect(settings.redirect_uri).toBe('https://alb.example/callback');
  });

  it('accepte une URL Keycloak absolue', () => {
    const settings = oidcSettings(
      { ...defaultConfig, keycloakUrl: 'http://localhost:8080/' },
      'http://localhost:5173',
    );
    expect(settings.authority).toBe('http://localhost:8080/realms/collector');
  });

  it('utilise Authorization Code avec PKCE, sans secret client', () => {
    const settings = oidcSettings(defaultConfig, 'https://alb.example');
    expect(settings).toMatchObject({ response_type: 'code', disablePKCE: false, client_id: 'web-app' });
    expect(settings.client_secret).toBeUndefined();
  });

  it('crée un UserManager', () => {
    expect(createUserManager(defaultConfig).settings.client_id).toBe('web-app');
  });
});

describe('safeReturnTo', () => {
  const origin = 'https://app.example';
  it.each([
    ['/seller', '/seller'],
    ['/buyer?page=2#top', '/buyer?page=2#top'],
    ['//evil.example', '/'],
    ['/\\evil.example', '/'],
    ['https://evil.example', '/'],
    ['/callback?code=x', '/'],
    [undefined, '/'],
    ['//[', '/'],
  ])('%s -> %s', (input, expected) => {
    expect(safeReturnTo(input, origin)).toBe(expected);
  });
});
