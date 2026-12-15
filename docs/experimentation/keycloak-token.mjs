#!/usr/bin/env node
// Obtient un jeton « catalog-api » (client credentials) et vérifie sa signature avec la JWKS du realm.
// Sans dépendance : fetch et node:crypto (format jwk). Node 24.
//
//   KEYCLOAK_URL=https://<dns-alb>/auth CLIENT_SECRET=<...> node docs/experimentation/keycloak-token.mjs
//
// Variables : KEYCLOAK_URL (obligatoire), CLIENT_SECRET (obligatoire, jamais en argument), REALM (défaut collector),
// CLIENT_ID (défaut catalog-api). Certificat auto-signé du POC : NODE_EXTRA_CA_CERTS=<fichier PEM du certificat de l'ALB>.
import { createPublicKey, verify } from 'node:crypto';

const { KEYCLOAK_URL, CLIENT_SECRET, REALM = 'collector', CLIENT_ID = 'catalog-api' } = process.env;
if (!KEYCLOAK_URL || !CLIENT_SECRET) {
  console.error('KEYCLOAK_URL et CLIENT_SECRET sont obligatoires.');
  process.exit(2);
}

const b64url = (s) => Buffer.from(s, 'base64url');
const step = (ok, msg) => console.log(`${ok ? 'OK ' : 'KO '} ${msg}`);
const fail = (msg) => { step(false, msg); process.exit(1); };
const issuer = `${KEYCLOAK_URL}/realms/${REALM}`;

// 1. Jeton en client credentials
const t0 = performance.now();
const tokenRes = await fetch(`${issuer}/protocol/openid-connect/token`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ grant_type: 'client_credentials', client_id: CLIENT_ID, client_secret: CLIENT_SECRET }),
});
if (!tokenRes.ok) fail(`jeton refusé (HTTP ${tokenRes.status})`);
const { access_token: jwt, token_type, expires_in } = await tokenRes.json();
step(true, `jeton obtenu (${token_type}, expire dans ${expires_in} s, ${(performance.now() - t0).toFixed(0)} ms)`);

// 2. Décodage de l'en-tête et des revendications
const [h, p, s] = jwt.split('.');
const header = JSON.parse(b64url(h).toString());
const claims = JSON.parse(b64url(p).toString());

// 3. JWKS du realm, clé choisie par kid
const jwks = await (await fetch(`${issuer}/protocol/openid-connect/certs`)).json();
const jwk = jwks.keys.find((k) => k.kid === header.kid);
if (!jwk) fail(`aucune clé de la JWKS ne correspond au kid ${header.kid}`);
step(true, `clé JWKS trouvée (kid ${header.kid.slice(0, 8)}…, ${jwk.kty}, alg ${header.alg})`);

// 4. Vérification de la signature (RS256 attendu)
if (header.alg !== 'RS256') fail(`algorithme inattendu : ${header.alg}`);
const key = createPublicKey({ key: jwk, format: 'jwk' });
const valid = verify('sha256', Buffer.from(`${h}.${p}`), key, b64url(s));
if (!valid) fail('signature invalide');
step(true, 'signature RS256 valide');

// 5. Revendications
const now = Math.floor(Date.now() / 1000);
if (claims.iss !== issuer) fail(`iss inattendu : ${claims.iss}`);
step(true, 'iss = issuer du realm');
if (claims.exp <= now) fail('jeton expiré');
step(true, `exp dans ${claims.exp - now} s`);
if (claims.azp !== CLIENT_ID) fail(`azp inattendu : ${claims.azp}`);
step(true, `azp = ${claims.azp}`);

// 6. Contre-épreuve : une signature altérée doit être rejetée
const tampered = Buffer.from(`${h}.${p}`.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')));
if (verify('sha256', tampered, key, b64url(s))) fail('un jeton altéré est accepté');
step(true, 'jeton altéré rejeté');
