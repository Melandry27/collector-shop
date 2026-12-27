import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultConfig } from '../config';
import { ApiError, createApi, putFile } from './client';
import type { NewArticle, UploadTicket } from './types';

const respond = (body: unknown, status = 200) =>
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(body === null ? null : JSON.stringify(body), { status }),
  );
const api = (token: string | null = 'jeton') => createApi(defaultConfig, async () => token);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('createApi', () => {
  it.each([
    ['categories', () => api().categories(), 'GET', '/api/catalog/categories', false],
    ['articles', () => api().articles({ page: 2, pageSize: 12, categoryId: 'coins' }), 'GET', '/api/catalog/articles?page=2&pageSize=12&categoryId=coins', false],
    ['article', () => api().article('a/1'), 'GET', '/api/catalog/articles/a%2F1', false],
    ['myArticles', () => api().myArticles(), 'GET', '/api/catalog/me/articles', true],
    ['myArticle', () => api().myArticle('a/1'), 'GET', '/api/catalog/me/articles/a%2F1', true],
    ['resubmitArticle', () => api().resubmitArticle('a1', {} as NewArticle), 'PUT', '/api/catalog/me/articles/a1', true],
    ['interests', () => api().interests(), 'GET', '/api/notifications/me/interests', true],
    ['saveInterests', () => api().saveInterests({ categoryIds: [] }), 'PUT', '/api/notifications/me/interests', true],
    ['notifications', () => api().notifications(), 'GET', '/api/notifications/me/notifications', true],
    ['markRead', () => api().markNotificationRead('n1'), 'POST', '/api/notifications/me/notifications/n1/read', true],
  ])('%s : %s %s', async (_name, call, method, path, authenticated) => {
    const fetchSpy = respond({});
    await call();
    const [url, init] = fetchSpy.mock.calls[0] as [URL, RequestInit];
    expect(url.pathname + url.search).toBe(path);
    expect(init.method).toBe(method);
    expect((init.headers as Record<string, string>).Authorization).toBe(
      authenticated ? 'Bearer jeton' : undefined,
    );
  });

  it('accepte une réponse 204 sans corps', async () => {
    respond(null, 204);
    await expect(api().markNotificationRead('n1')).resolves.toBeUndefined();
  });

  it('refuse un appel protégé sans jeton, sans toucher au réseau', async () => {
    const fetchSpy = respond({});
    await expect(api(null).myArticles()).rejects.toMatchObject({ status: 401 });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it.each([
    [{ message: ['titre requis', 'prix négatif'] }, ['titre requis', 'prix négatif']],
    [{ message: 'invalide' }, ['invalide']],
    [{}, []],
  ])('remonte les messages d’erreur %j', async (body, messages) => {
    respond(body, 400);
    await expect(api().categories()).rejects.toMatchObject({ status: 400, messages });
  });

  it('tolère une erreur sans JSON', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('<html>', { status: 502 }));
    await expect(api().categories()).rejects.toMatchObject({ status: 502, messages: [] });
  });

  it('signale une panne réseau par le statut 0', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'));
    await expect(api().categories()).rejects.toMatchObject({ status: 0 });
  });
});

describe('envoi des photos', () => {
  function stubXhr(outcome: number | 'network') {
    const headers: Record<string, string> = {};
    const open = vi.fn();
    class FakeXhr {
      status = typeof outcome === 'number' ? outcome : 0;
      upload: { onprogress?: (event: unknown) => void } = {};
      onload?: () => void;
      onerror?: () => void;
      open = open;
      setRequestHeader(name: string, value: string) {
        headers[name] = value;
      }
      send() {
        this.upload.onprogress?.({ lengthComputable: false });
        this.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 2 });
        queueMicrotask(() => (outcome === 'network' ? this.onerror?.() : this.onload?.()));
      }
    }
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    return { headers, open };
  }
  const file = new File(['abc'], 'piece.png', { type: 'image/png' });
  const ticket: UploadTicket = {
    photoKey: 'k1',
    uploadUrl: 'https://bucket.test/k1?X-Amz-Signature=x',
    method: 'PUT',
    headers: { 'Content-Type': 'image/png', 'x-amz-meta-owner': 'u1', 'Content-Length': '3' },
    expiresAt: '2026-12-17T12:00:00Z',
  };

  it('envoie exactement les en-têtes signés, sans le jeton ni Content-Length', async () => {
    const { headers, open } = stubXhr(200);
    const progress = vi.fn();
    await putFile(ticket, file, progress);
    expect(open).toHaveBeenCalledWith('PUT', ticket.uploadUrl);
    expect(headers).toEqual({ 'Content-Type': 'image/png', 'x-amz-meta-owner': 'u1' });
    expect(progress).toHaveBeenCalledTimes(1);
    expect(progress).toHaveBeenCalledWith(0.5);
  });

  it('échoue sur un refus du stockage', async () => {
    stubXhr(403);
    await expect(putFile(ticket, file, vi.fn())).rejects.toBeInstanceOf(ApiError);
  });

  it('échoue sur une panne réseau', async () => {
    stubXhr('network');
    await expect(putFile(ticket, file, vi.fn())).rejects.toMatchObject({ status: 0 });
  });

  it('demande l’URL avec le type et la taille, puis renvoie la clé', async () => {
    stubXhr(200);
    const fetchSpy = respond(ticket, 201);
    await expect(api().uploadPhoto(file, vi.fn())).resolves.toBe('k1');
    const init = fetchSpy.mock.calls[0]?.[1];
    expect(JSON.parse(String(init?.body))).toEqual({ contentType: 'image/png', sizeBytes: 3 });
  });
});
