// Lecture anonyme du catalogue (US-05) avec montée en charge par paliers.
// Débit imposé (ramping-arrival-rate) : si l'application ralentit, k6 ajoute des utilisateurs virtuels au
// lieu de ralentir avec elle. La latence mesurée reste donc celle que subirait un vrai trafic.
import { check } from 'k6';
import http from 'k6/http';
import { BASE_URL, commonOptions, summaryFor } from './lib/config.js';

const PEAK_RPS = Number(__ENV.PEAK_RPS || 60);
const HOLD = __ENV.HOLD || '3m';
const CATEGORIES = ['cartes', 'monnaies', 'timbres', 'vinyles', 'figurines', 'montres', 'livres-bd'];

export const options = {
  ...commonOptions,
  scenarios: {
    catalog: {
      executor: 'ramping-arrival-rate',
      startRate: 5,
      timeUnit: '1s',
      preAllocatedVUs: 50,
      maxVUs: 400,
      stages: [
        { target: Math.ceil(PEAK_RPS / 4), duration: '1m' }, // charge nominale, 2 pods
        { target: PEAK_RPS, duration: '1m' }, // montée : le HPA ajoute des pods
        { target: PEAK_RPS, duration: HOLD }, // plateau : la latence doit se stabiliser
        { target: 5, duration: '30s' }, // descente : retrait des pods après 2 minutes
      ],
    },
  },
};

const api = (name) => ({ tags: { kind: 'api', name } });

export default function () {
  // Répartition d'un visiteur : 60 % liste, 25 % liste filtrée, 15 % détail d'un article.
  const draw = Math.random();
  if (draw < 0.25) {
    const category = CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)];
    const filtered = http.get(`${BASE_URL}/api/catalog/articles?categoryId=${category}`, api('GET /articles?categoryId'));
    check(filtered, { 'liste filtrée : 200': (response) => response.status === 200 });
    return;
  }
  const list = http.get(`${BASE_URL}/api/catalog/articles`, api('GET /articles'));
  const listed = check(list, { 'liste : 200': (response) => response.status === 200 });
  if (listed && draw < 0.4) {
    const items = list.json('items');
    if (items.length > 0) {
      const { id } = items[Math.floor(Math.random() * items.length)];
      const detail = http.get(`${BASE_URL}/api/catalog/articles/${id}`, api('GET /articles/:id'));
      check(detail, { 'détail : 200': (response) => response.status === 200 });
    }
  }
}

export const handleSummary = summaryFor('catalog-read');
