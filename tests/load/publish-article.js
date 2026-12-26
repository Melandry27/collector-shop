// Publication authentifiée (US-02, US-03) : URL pré-signée, envoi de la photo dans S3, soumission de l'article.
// Sert aussi à remplir le catalogue avant catalog-read.js : lancer ce scénario en premier.
import { check, sleep } from 'k6';
import exec from 'k6/execution';
import encoding from 'k6/encoding';
import http from 'k6/http';
import { BASE_URL, commonOptions, summaryFor } from './lib/config.js';
import { login, refresh } from './lib/keycloak.js';

const VUS = Number(__ENV.VUS || 5);
const CATEGORIES = ['cartes', 'monnaies', 'timbres', 'vinyles', 'figurines', 'montres', 'livres-bd'];
// PNG valide de 1 x 1 pixel.
const PHOTO = encoding.b64decode(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
);

export const options = {
  ...commonOptions,
  scenarios: {
    publish: {
      executor: 'ramping-vus',
      stages: [
        { target: VUS, duration: '20s' },
        { target: VUS, duration: __ENV.HOLD || '1m' },
        { target: 0, duration: '10s' },
      ],
    },
  },
};

let tokens;

export default function () {
  try {
    tokens = tokens ? refresh(tokens) : login(__ENV.SELLER_USERNAME || 'demo-seller', __ENV.SELLER_PASSWORD);
  } catch (error) {
    // Inutile d'insister : Keycloak bloquerait le compte de démonstration (protection contre la force brute).
    exec.test.abort(error.message);
  }
  const api = (name) => ({
    headers: { Authorization: `Bearer ${tokens.accessToken}`, 'Content-Type': 'application/json' },
    tags: { kind: 'api', name },
  });

  const slot = http.post(
    `${BASE_URL}/api/catalog/photos/upload-urls`,
    JSON.stringify({ contentType: 'image/png', sizeBytes: PHOTO.byteLength }),
    api('POST /photos/upload-urls'),
  );
  if (!check(slot, { "URL d'envoi : 201": (response) => response.status === 201 })) return;
  const { photoKey, uploadUrl, headers } = slot.json();

  const upload = http.put(uploadUrl, PHOTO, { headers, tags: { kind: 's3', name: 'PUT photo (S3)' } });
  if (!check(upload, { 'photo envoyée : 200': (response) => response.status === 200 })) return;

  const article = http.post(
    `${BASE_URL}/api/catalog/articles`,
    JSON.stringify({
      title: `Test de charge ${__VU}-${__ITER}`,
      description: 'Article créé par le test de charge k6, à supprimer avec l’environnement.',
      categoryId: CATEGORIES[__ITER % CATEGORIES.length],
      priceCents: 1000 + ((__ITER * 37) % 4000),
      shippingCents: 500,
      photoKeys: [photoKey],
    }),
    api('POST /articles'),
  );
  check(article, {
    'article créé : 201': (response) => response.status === 201,
    'article publié par le contrôle': (response) => response.status === 201 && response.json('status') === 'PUBLISHED',
  });
  sleep(1);
}

export const handleSummary = summaryFor('publish-article');
