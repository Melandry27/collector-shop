import type { AppConfig } from '../config';
import type {
  ArticleDetail,
  ArticlePage,
  Category,
  Interests,
  NewArticle,
  Notification,
  ReviewResult,
  SellerArticle,
  SellerArticleDetail,
  UploadTicket,
} from './types';

export class ApiError extends Error {
  constructor(
    /** Code HTTP ; 0 si aucune réponse n'a été reçue. */
    readonly status: number,
    readonly messages: string[] = [],
  ) {
    super(messages.join(' ; ') || `HTTP ${status}`);
    this.name = 'ApiError';
  }
}

type ProgressListener = (ratio: number) => void;

export interface Api {
  categories(): Promise<Category[]>;
  articles(query: { categoryId?: string; page: number; pageSize: number }): Promise<ArticlePage>;
  article(id: string): Promise<ArticleDetail>;
  /** Demande une URL pré-signée puis envoie le fichier ; renvoie la clé à joindre à l'article. */
  uploadPhoto(file: File, onProgress: ProgressListener): Promise<string>;
  submitArticle(article: NewArticle): Promise<ReviewResult>;
  myArticles(): Promise<SellerArticle[]>;
  myArticle(id: string): Promise<SellerArticleDetail>;
  /** Corrige un article refusé et rejoue le contrôle (409 si l'article n'est pas refusé). */
  resubmitArticle(id: string, article: NewArticle): Promise<ReviewResult>;
  interests(): Promise<Interests>;
  saveInterests(interests: Interests): Promise<void>;
  notifications(): Promise<Notification[]>;
  markNotificationRead(id: string): Promise<void>;
}

/** En-têtes que le navigateur calcule lui-même et interdit de poser. */
const BROWSER_MANAGED_HEADERS = new Set(['host', 'content-length']);

/** PUT vers le stockage objet. XMLHttpRequest, car fetch ne donne pas la progression d'un envoi. */
export function putFile(ticket: UploadTicket, file: File, onProgress: ProgressListener): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(ticket.method, ticket.uploadUrl);
    // Uniquement les en-têtes signés, et jamais le jeton d'accès : la signature est dans l'URL.
    for (const [name, value] of Object.entries(ticket.headers)) {
      if (!BROWSER_MANAGED_HEADERS.has(name.toLowerCase())) xhr.setRequestHeader(name, value);
    }
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new ApiError(xhr.status));
    xhr.onerror = () => reject(new ApiError(0));
    xhr.send(file);
  });
}

export function createApi(
  config: Pick<AppConfig, 'apiCatalogUrl' | 'apiNotificationsUrl'>,
  getToken: () => Promise<string | null>,
): Api {
  async function request<T>(url: string, options: { auth?: boolean; method?: string; body?: unknown } = {}) {
    const headers: Record<string, string> = {};
    if (options.auth) {
      const token = await getToken();
      if (!token) throw new ApiError(401);
      headers.Authorization = `Bearer ${token}`;
    }
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';

    let response: Response;
    try {
      response = await fetch(new URL(url, window.location.origin), {
        method: options.method ?? 'GET',
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
      });
    } catch {
      throw new ApiError(0);
    }
    if (!response.ok) {
      const payload: unknown = await response.json().catch(() => null);
      const message = (payload as { message?: unknown } | null)?.message;
      throw new ApiError(
        response.status,
        Array.isArray(message) ? message.map(String) : typeof message === 'string' ? [message] : [],
      );
    }
    const text = await response.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }

  const catalog = config.apiCatalogUrl;
  const notifications = config.apiNotificationsUrl;

  return {
    categories: () => request(`${catalog}/categories`),
    articles: ({ categoryId, page, pageSize }) => {
      const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (categoryId) query.set('categoryId', categoryId);
      return request(`${catalog}/articles?${query}`);
    },
    article: (id) => request(`${catalog}/articles/${encodeURIComponent(id)}`),
    uploadPhoto: async (file, onProgress) => {
      const ticket = await request<UploadTicket>(`${catalog}/photos/upload-urls`, {
        auth: true,
        method: 'POST',
        body: { contentType: file.type, sizeBytes: file.size },
      });
      await putFile(ticket, file, onProgress);
      return ticket.photoKey;
    },
    submitArticle: (article) => request(`${catalog}/articles`, { auth: true, method: 'POST', body: article }),
    myArticles: () => request(`${catalog}/me/articles`, { auth: true }),
    myArticle: (id) => request(`${catalog}/me/articles/${encodeURIComponent(id)}`, { auth: true }),
    resubmitArticle: (id, article) =>
      request(`${catalog}/me/articles/${encodeURIComponent(id)}`, { auth: true, method: 'PUT', body: article }),
    interests: () => request(`${notifications}/me/interests`, { auth: true }),
    saveInterests: async (interests) => {
      await request(`${notifications}/me/interests`, { auth: true, method: 'PUT', body: interests });
    },
    notifications: () => request(`${notifications}/me/notifications`, { auth: true }),
    markNotificationRead: async (id) => {
      await request(`${notifications}/me/notifications/${encodeURIComponent(id)}/read`, {
        auth: true,
        method: 'POST',
      });
    },
  };
}
