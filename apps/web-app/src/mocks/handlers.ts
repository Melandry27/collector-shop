import { http, HttpResponse, delay } from 'msw';
import type { ArticleDetail, NewArticle, Notification, ReasonCode, ReviewStatus, SellerArticle } from '../api/types';

/** Données simulées (npm run dev:mock), conformes au contrat de src/api/types.ts et aux catégories de catalog-service. */
const categories = [
  { id: 'cartes', name: 'Cartes à collectionner' },
  { id: 'figurines', name: 'Figurines' },
  { id: 'livres-bd', name: 'Livres et bandes dessinées' },
  { id: 'monnaies', name: 'Monnaies' },
  { id: 'montres', name: 'Montres' },
  { id: 'timbres', name: 'Timbres' },
  { id: 'vinyles', name: 'Vinyles' },
];

function placeholder(label: string, hue: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="hsl(${hue} 28% 84%)"/><text x="200" y="145" text-anchor="middle" font-family="sans-serif" font-size="26" fill="hsl(${hue} 40% 20%)">${label}</text><text x="200" y="178" text-anchor="middle" font-family="sans-serif" font-size="15" fill="hsl(${hue} 40% 20%)">photo de démonstration</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const article = (id: string, title: string, categoryId: string, priceCents: number, shippingCents: number, hue: number, day: number): ArticleDetail => ({
  id,
  title,
  categoryId,
  priceCents,
  shippingCents,
  currency: 'EUR',
  photoUrls: [placeholder('Photo 1', hue), placeholder('Photo 2', hue + 25)],
  publishedAt: `2026-12-${String(day).padStart(2, '0')}T10:00:00Z`,
  description: 'Objet fictif, utilisé pour développer l’interface avant la fusion de l’API.\nBon état général, envoi protégé.',
});

export function createMockDb() {
  return {
    articles: [
      article('a1', 'Carte illustrée, série 1998', 'cartes', 4500, 390, 205, 16),
      article('a2', 'Pièce de 5 francs en argent', 'monnaies', 3200, 450, 42, 15),
      article('a3', 'Planche de timbres aériens', 'timbres', 7800, 0, 172, 14),
      article('a4', '33 tours de jazz, pressage d’époque', 'vinyles', 2600, 690, 330, 12),
      article('a5', 'Lot de cartes postales anciennes', 'cartes', 1900, 390, 265, 10),
    ],
    mine: [
      { id: 'a1', title: 'Carte illustrée, série 1998', status: 'PUBLISHED', reasons: [], priceCents: 4500, updatedAt: '2026-12-16T10:00:00Z' },
      { id: 'm2', title: 'Médaille commémorative', status: 'REFUSED', reasons: ['CONTACT_INFO_IN_DESCRIPTION', 'ABNORMAL_PRICE'], priceCents: 0, updatedAt: '2026-12-13T09:30:00Z' },
      { id: 'm3', title: 'Carte dédicacée', status: 'MANUAL_REVIEW', reasons: ['PRICE_ABOVE_CATEGORY_MEDIAN'], priceCents: 620000, updatedAt: '2026-12-11T16:10:00Z' },
    ] as SellerArticle[],
    interests: ['cartes'],
    notifications: [
      { id: 'n1', articleId: 'a1', title: 'Carte illustrée, série 1998', priceCents: 4500, createdAt: '2026-12-16T10:00:05Z', read: false },
      { id: 'n2', articleId: 'a5', title: 'Lot de cartes postales anciennes', priceCents: 1900, createdAt: '2026-12-10T10:00:04Z', read: true },
    ] as Notification[],
  };
}

export type MockDb = ReturnType<typeof createMockDb>;

/** Imitation grossière du contrôle automatique, pour voir les trois issues à l'écran. */
function review(input: NewArticle): { status: ReviewStatus; reasons: ReasonCode[] } {
  const reasons: ReasonCode[] = [];
  if (/\S+@\S+\.\S+|(\d[\s.-]?){10}/.test(input.description)) reasons.push('CONTACT_INFO_IN_DESCRIPTION');
  if (input.priceCents <= 0 || input.priceCents > 1_000_000) reasons.push('ABNORMAL_PRICE');
  if (reasons.length) return { status: 'REFUSED', reasons };
  if (input.priceCents > 500_000) return { status: 'MANUAL_REVIEW', reasons: ['PRICE_ABOVE_CATEGORY_MEDIAN'] };
  return { status: 'PUBLISHED', reasons: [] };
}

export function createHandlers(db: MockDb, latency = 0) {
  const catalog = '*/api/catalog';
  const notif = '*/api/notifications';
  const unauthorized = (request: Request) =>
    request.headers.get('Authorization')?.startsWith('Bearer ') ? null : new HttpResponse(null, { status: 401 });
  let sequence = 0;

  return [
    http.get(`${catalog}/categories`, () => HttpResponse.json(categories)),
    http.get(`${catalog}/articles`, async ({ request }) => {
      await delay(latency);
      const query = new URL(request.url).searchParams;
      const categoryId = query.get('categoryId');
      const page = Number(query.get('page') ?? 1);
      const size = Number(query.get('pageSize') ?? 12);
      const all = db.articles.filter((item) => !categoryId || item.categoryId === categoryId);
      const items = all.slice((page - 1) * size, page * size).map((item) => {
        const summary: Partial<ArticleDetail> = { ...item };
        delete summary.description;
        return summary;
      });
      return HttpResponse.json({ items, total: all.length });
    }),
    http.get(`${catalog}/articles/:id`, ({ params }) => {
      const found = db.articles.find((item) => item.id === params.id);
      return found ? HttpResponse.json(found) : new HttpResponse(null, { status: 404 });
    }),
    http.post(`${catalog}/photos/upload-urls`, ({ request }) => {
      const denied = unauthorized(request);
      if (denied) return denied;
      const key = `mock-${++sequence}`;
      return HttpResponse.json(
        { photoKey: key, uploadUrl: `${new URL(request.url).origin}/mock-s3/${key}`, method: 'PUT', headers: {}, expiresAt: new Date(Date.now() + 300_000).toISOString() },
        { status: 201 },
      );
    }),
    http.put('*/mock-s3/:key', async () => {
      await delay(latency * 3);
      return new HttpResponse(null, { status: 200 });
    }),
    http.post(`${catalog}/articles`, async ({ request }) => {
      const denied = unauthorized(request);
      if (denied) return denied;
      const input = (await request.json()) as NewArticle;
      const id = `new-${++sequence}`;
      const outcome = review(input);
      const now = new Date().toISOString();
      db.mine.unshift({ id, title: input.title, priceCents: input.priceCents, updatedAt: now, ...outcome });
      if (outcome.status === 'PUBLISHED') {
        db.articles.unshift({ ...article(id, input.title, input.categoryId, input.priceCents, input.shippingCents, 120, 17), description: input.description });
      }
      return HttpResponse.json({ id, ...outcome }, { status: 201 });
    }),
    http.get(`${catalog}/me/articles`, ({ request }) => unauthorized(request) ?? HttpResponse.json(db.mine)),
    http.get(`${catalog}/me/articles/:id`, ({ request, params }) => {
      const denied = unauthorized(request);
      if (denied) return denied;
      const found = db.mine.find((item) => item.id === params.id);
      return found
        ? HttpResponse.json({
            description: 'Belle pièce, appelez le 06 12 34 56 78.',
            categoryId: 'monnaies',
            shippingCents: 300,
            photoKeys: [`photo-${found.id}`],
            photoUrls: [placeholder('Photo 1', 42)],
            ...found,
          })
        : new HttpResponse(null, { status: 404 });
    }),
    http.put(`${catalog}/me/articles/:id`, async ({ request, params }) => {
      const denied = unauthorized(request);
      if (denied) return denied;
      const found = db.mine.find((item) => item.id === params.id);
      if (!found) return new HttpResponse(null, { status: 404 });
      if (found.status !== 'REFUSED') return new HttpResponse(null, { status: 409 });
      const input = (await request.json()) as NewArticle;
      const outcome = review(input);
      Object.assign(found, { title: input.title, priceCents: input.priceCents, updatedAt: new Date().toISOString(), ...outcome });
      return HttpResponse.json({ id: found.id, ...outcome });
    }),
    http.get(`${notif}/me/interests`, ({ request }) => unauthorized(request) ?? HttpResponse.json({ categoryIds: db.interests })),
    http.put(`${notif}/me/interests`, async ({ request }) => {
      const denied = unauthorized(request);
      if (denied) return denied;
      db.interests = ((await request.json()) as { categoryIds: string[] }).categoryIds;
      return HttpResponse.json({ categoryIds: db.interests });
    }),
    http.get(`${notif}/me/notifications`, ({ request }) => unauthorized(request) ?? HttpResponse.json(db.notifications)),
    http.post(`${notif}/me/notifications/:id/read`, ({ request, params }) => {
      const denied = unauthorized(request);
      if (denied) return denied;
      db.notifications = db.notifications.map((item) => (item.id === params.id ? { ...item, read: true } : item));
      return new HttpResponse(null, { status: 204 });
    }),
  ];
}
