// Connexion d'un utilisateur de démonstration par le même chemin que le navigateur : Authorization Code
// avec PKCE, sur le client public « web-app ». Aucun client de test ni flux « mot de passe » à ouvrir
// dans Keycloak pour les besoins du test de charge.
import crypto from 'k6/crypto';
import encoding from 'k6/encoding';
import http from 'k6/http';
import { BASE_URL } from './config.js';

const REALM_URL = `${__ENV.KEYCLOAK_URL || `${BASE_URL}/auth`}/realms/collector/protocol/openid-connect`;
const CLIENT_ID = 'web-app';
const REDIRECT_URI = `${BASE_URL}/callback`;
const params = { tags: { kind: 'auth' } };

const encodeForm = (fields) =>
  Object.entries(fields)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&');

function requestTokens(fields) {
  const response = http.post(`${REALM_URL}/token`, { client_id: CLIENT_ID, ...fields }, params);
  if (response.status !== 200) {
    throw new Error(`Jeton refusé par Keycloak : ${response.status}`);
  }
  const body = response.json();
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token,
    // Renouvelé 60 s avant l'expiration (jeton d'accès de 5 minutes).
    renewAt: Date.now() + (body.expires_in - 60) * 1000,
  };
}

export function login(username, password) {
  if (!password) {
    throw new Error('SELLER_PASSWORD est obligatoire (Secret Kubernetes keycloak-demo-users, clé seller).');
  }
  const verifier = encoding.b64encode(crypto.randomBytes(32), 'rawurl');
  const challenge = crypto.sha256(verifier, 'base64rawurl');
  const page = http.get(
    `${REALM_URL}/auth?${encodeForm({
      client_id: CLIENT_ID,
      redirect_uri: REDIRECT_URI,
      response_type: 'code',
      scope: 'openid',
      code_challenge: challenge,
      code_challenge_method: 'S256',
    })}`,
    params,
  );
  const action = page.html('form').attr('action');
  if (!action) {
    throw new Error(`Formulaire de connexion Keycloak introuvable (statut ${page.status}).`);
  }
  const answer = http.post(action, { username, password }, { ...params, redirects: 0 });
  const code = /[?&]code=([^&]+)/.exec(answer.headers.Location || '')?.[1];
  if (!code) {
    throw new Error(`Connexion refusée par Keycloak (statut ${answer.status}) : vérifier SELLER_PASSWORD.`);
  }
  return requestTokens({
    grant_type: 'authorization_code',
    code: decodeURIComponent(code),
    redirect_uri: REDIRECT_URI,
    code_verifier: verifier,
  });
}

export const refresh = (tokens) =>
  Date.now() < tokens.renewAt
    ? tokens
    : requestTokens({ grant_type: 'refresh_token', refresh_token: tokens.refreshToken });
