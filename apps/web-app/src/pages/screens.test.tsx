import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { ApiContext } from '../api/api-context';
import { ApiError, type Api } from '../api/client';
import type { ArticleDetail, ReviewResult, SellerArticleDetail } from '../api/types';
import { fakeAuth, renderWithAuth } from '../auth/test-utils';
import type { Role } from '../auth/roles';
import i18n from '../i18n';

const article: ArticleDetail = {
  id: 'a1',
  title: 'Pièce de 5 francs',
  categoryId: 'coins',
  priceCents: 3200,
  shippingCents: 450,
  currency: 'EUR',
  photoUrls: ['https://photos.test/1.jpg', 'https://photos.test/2.jpg'],
  publishedAt: '2026-12-15T10:00:00Z',
  description: 'Argent, bon état.',
};

const refused: SellerArticleDetail = {
  id: 'a2',
  title: 'Médaille',
  description: 'Appelez le 06 12 34 56 78',
  categoryId: 'coins',
  priceCents: 4550,
  shippingCents: 300,
  photoKeys: ['k1', 'k2'],
  photoUrls: ['https://photos.test/k1.jpg', 'https://photos.test/k2.jpg'],
  status: 'REFUSED',
  reasons: ['CONTACT_INFO_IN_DESCRIPTION'],
  updatedAt: '2026-12-15T10:00:00Z',
};

function fakeApi(overrides: Partial<Api> = {}): Api {
  return {
    categories: vi.fn(async () => [{ id: 'coins', name: 'Monnaies' }]),
    articles: vi.fn(async () => ({ items: [article], total: 1 })),
    article: vi.fn(async () => article),
    uploadPhoto: vi.fn(async () => 'key-1'),
    submitArticle: vi.fn(async (): Promise<ReviewResult> => ({ id: 'a9', status: 'PUBLISHED', reasons: [] })),
    myArticles: vi.fn(async () => []),
    myArticle: vi.fn(async () => refused),
    resubmitArticle: vi.fn(async (): Promise<ReviewResult> => ({ id: 'a2', status: 'PUBLISHED', reasons: [] })),
    interests: vi.fn(async () => ({ categoryIds: [] })),
    saveInterests: vi.fn(async () => undefined),
    notifications: vi.fn(async () => []),
    markNotificationRead: vi.fn(async () => undefined),
    ...overrides,
  };
}

function open(path: string, api: Api, role?: Role) {
  const auth = role ? fakeAuth({ status: 'authenticated', roles: [role] }) : fakeAuth();
  renderWithAuth(
    <ApiContext.Provider value={api}>
      <App />
    </ApiContext.Provider>,
    auth,
    path,
  );
  return auth;
}

describe('catalogue', () => {
  it('liste les articles en vente, sans compte', async () => {
    open('/', fakeApi());
    expect(await screen.findByRole('link', { name: 'Pièce de 5 francs' })).toHaveAttribute('href', '/articles/a1');
    expect(screen.getByText('1 article en vente')).toBeInTheDocument();
  });

  it('filtre par catégorie', async () => {
    const api = fakeApi();
    open('/', api);
    await screen.findByRole('option', { name: 'Monnaies' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Catégorie' }), { target: { value: 'coins' } });
    await waitFor(() => expect(api.articles).toHaveBeenLastCalledWith({ categoryId: 'coins', page: 1, pageSize: 12 }));
  });

  it('pagine', async () => {
    const api = fakeApi({ articles: vi.fn(async () => ({ items: [{ ...article, shippingCents: 0 }], total: 30 })) });
    open('/', api);
    fireEvent.click(await screen.findByRole('button', { name: 'Suivant' }));
    await waitFor(() => expect(api.articles).toHaveBeenLastCalledWith({ categoryId: undefined, page: 2, pageSize: 12 }));
    fireEvent.click(await screen.findByRole('button', { name: 'Précédent' }));
    await waitFor(() => expect(api.articles).toHaveBeenLastCalledWith({ categoryId: undefined, page: 1, pageSize: 12 }));
  });

  it('propose de tout revoir quand une catégorie est vide', async () => {
    const api = fakeApi({ articles: vi.fn(async () => ({ items: [], total: 0 })) });
    open('/?category=coins', api);
    fireEvent.click(await screen.findByRole('button', { name: 'Voir tout le catalogue' }));
    expect(await screen.findByText('Les articles publiés apparaîtront ici.')).toBeInTheDocument();
  });

  it('permet de réessayer après une panne', async () => {
    const articles = vi.fn().mockRejectedValueOnce(new ApiError(0)).mockResolvedValue({ items: [article], total: 1 });
    open('/', fakeApi({ articles }));
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByRole('link', { name: 'Pièce de 5 francs' })).toBeInTheDocument();
  });
});

describe('détail', () => {
  it('affiche prix, port, total et change de photo', async () => {
    open('/articles/a1', fakeApi());
    expect(await screen.findByRole('heading', { level: 1, name: 'Pièce de 5 francs' })).toBeInTheDocument();
    expect(screen.getByText(/36,50/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Afficher la photo 2' }));
    expect(screen.getByRole('img', { name: 'Pièce de 5 francs, photo 2' })).toHaveAttribute('src', article.photoUrls[1]);
  });

  it('affiche un repli quand la photo ne charge pas', async () => {
    open('/articles/a1', fakeApi({ article: vi.fn(async () => ({ ...article, photoUrls: ['https://x.test/1.jpg'] })) }));
    fireEvent.error(await screen.findByRole('img'));
    expect(screen.getByText('Photo indisponible')).toBeInTheDocument();
  });

  it('explique un 404', async () => {
    open('/articles/x', fakeApi({ article: vi.fn(async () => Promise.reject(new ApiError(404))) }));
    expect(await screen.findByRole('heading', { name: 'Cet article n’est plus en vente' })).toBeInTheDocument();
  });

  it('propose de réessayer sur une autre erreur', async () => {
    open('/articles/x', fakeApi({ article: vi.fn(async () => Promise.reject(new ApiError(500))) }));
    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeInTheDocument();
  });
});

describe('mes articles', () => {
  const list = [
    { id: 'a1', title: 'Carte', status: 'PUBLISHED' as const, reasons: [], priceCents: 100, updatedAt: '2026-12-15T10:00:00Z' },
    { id: 'a2', title: 'Médaille', status: 'REFUSED' as const, reasons: ['MISSING_PHOTO' as const], priceCents: 100, updatedAt: '2026-12-15T10:00:00Z' },
    { id: 'a3', title: 'Timbre', status: 'MANUAL_REVIEW' as const, reasons: ['PRICE_ABOVE_CATEGORY_MEDIAN' as const], priceCents: 100, updatedAt: '2026-12-15T10:00:00Z' },
  ];

  it('affiche les trois statuts et les motifs en français', async () => {
    open('/seller', fakeApi({ myArticles: vi.fn(async () => list) }), 'seller');
    expect(await screen.findByText('Publié')).toBeInTheDocument();
    expect(screen.getByText('Refusé')).toBeInTheDocument();
    expect(screen.getByText('En revue')).toBeInTheDocument();
    expect(screen.getByText('Une photo est manquante ou illisible.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Médaille' })).not.toBeInTheDocument();
    // Seul l'article refusé peut être corrigé.
    expect(screen.getAllByText('Corriger')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Corriger Médaille' })).toHaveAttribute('href', '/seller/articles/a2/edit');
  });

  it('traduit les motifs en anglais (US-09)', async () => {
    open('/seller', fakeApi({ myArticles: vi.fn(async () => list) }), 'seller');
    await screen.findByText('Publié');
    await i18n.changeLanguage('en');
    expect(await screen.findByText('A photo is missing or unreadable.')).toBeInTheDocument();
  });

  it('montre un état vide', async () => {
    open('/seller', fakeApi(), 'seller');
    expect(await screen.findByText('Vous n’avez encore rien mis en vente')).toBeInTheDocument();
  });

  it('propose de se reconnecter sur un 401', async () => {
    const auth = open('/seller', fakeApi({ myArticles: vi.fn(async () => Promise.reject(new ApiError(401))) }), 'seller');
    expect(await screen.findByRole('heading', { name: 'Votre session a expiré' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(auth.login).toHaveBeenCalled();
  });

  it('explique un 403', async () => {
    open('/seller', fakeApi({ myArticles: vi.fn(async () => Promise.reject(new ApiError(403))) }), 'seller');
    expect(await screen.findByText('Votre compte n’a pas le rôle nécessaire pour cette action.')).toBeInTheDocument();
  });
});

describe('notifications', () => {
  const items = [{ id: 'n1', articleId: 'a1', title: 'Pièce', priceCents: 3200, createdAt: '2026-12-16T10:00:00Z', read: false }];

  it('marque une notification comme lue', async () => {
    const api = fakeApi({ notifications: vi.fn(async () => items) });
    open('/buyer', api, 'buyer');
    fireEvent.click(await screen.findByRole('button', { name: /Marquer comme lue/ }));
    await waitFor(() => expect(screen.queryByText('Nouveau')).not.toBeInTheDocument());
    expect(api.markNotificationRead).toHaveBeenCalledWith('n1');
  });

  it('garde la notification non lue si l’appel échoue', async () => {
    const api = fakeApi({ notifications: vi.fn(async () => items), markNotificationRead: vi.fn(async () => Promise.reject(new ApiError(500))) });
    open('/buyer', api, 'buyer');
    fireEvent.click(await screen.findByRole('button', { name: /Marquer comme lue/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('n’a pas pu être marquée');
    expect(screen.getByText('Nouveau')).toBeInTheDocument();
  });

  it('montre un état vide', async () => {
    open('/buyer', fakeApi(), 'buyer');
    expect(await screen.findByText('Aucune notification')).toBeInTheDocument();
  });

  it('propose de réessayer après une panne', async () => {
    open('/buyer', fakeApi({ notifications: vi.fn(async () => Promise.reject(new ApiError(0))) }), 'buyer');
    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeInTheDocument();
  });
});

describe('centres d’intérêt', () => {
  it('enregistre la sélection', async () => {
    const api = fakeApi();
    open('/buyer/interests', api, 'buyer');
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Monnaies' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText('Vos centres d’intérêt sont enregistrés.')).toBeInTheDocument();
    expect(api.saveInterests).toHaveBeenCalledWith({ categoryIds: ['coins'] });
  });

  it('conserve la sélection en cas d’échec', async () => {
    const api = fakeApi({ interests: vi.fn(async () => ({ categoryIds: ['coins'] })), saveInterests: vi.fn(async () => Promise.reject(new ApiError(0))) });
    open('/buyer/interests', api, 'buyer');
    const box = await screen.findByRole('checkbox', { name: 'Monnaies' });
    fireEvent.click(box);
    fireEvent.click(box);
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Votre sélection est conservée');
    expect(box).toBeChecked();
  });

  it('propose de réessayer si le chargement échoue', async () => {
    open('/buyer/interests', fakeApi({ interests: vi.fn(async () => Promise.reject(new ApiError(0))) }), 'buyer');
    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeInTheDocument();
  });
});

describe('publication', () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:apercu');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => vi.restoreAllMocks());

  const file = (name: string, type: string, size = 10) => {
    const value = new File(['x'], name, { type });
    Object.defineProperty(value, 'size', { value: size });
    return value;
  };
  const select = (...files: File[]) => fireEvent.change(screen.getByLabelText('Photos'), { target: { files } });
  const fill = () => {
    fireEvent.change(screen.getByLabelText('Titre'), { target: { value: 'Pièce' } });
    fireEvent.change(screen.getByLabelText('Catégorie'), { target: { value: 'coins' } });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Argent' } });
    fireEvent.change(screen.getByLabelText('Prix (€)'), { target: { value: '45,50' } });
    fireEvent.change(screen.getByLabelText('Frais de port (€)'), { target: { value: '4' } });
  };
  const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Soumettre l’annonce' }));
  const ready = async (api = fakeApi()) => {
    open('/seller/new', api, 'seller');
    await screen.findByRole('option', { name: 'Monnaies' });
    return api;
  };

  it('signale chaque champ manquant et place le focus sur le premier', async () => {
    const api = await ready();
    submit();
    expect(screen.getByText('Ajoutez au moins une photo.')).toBeInTheDocument();
    expect(screen.getByLabelText('Titre')).toHaveAccessibleDescription('Indiquez un titre.');
    expect(screen.getByLabelText('Titre')).toBeInvalid();
    expect(screen.getByLabelText('Photos')).toHaveFocus();
    expect(api.submitArticle).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Titre'), { target: { value: 'P' } });
    expect(screen.queryByText('Indiquez un titre.')).not.toBeInTheDocument();
  });

  it.each([
    ['notice.pdf', 'application/pdf', 10, 'notice.pdf : format non accepté.'],
    ['grande.jpg', 'image/jpeg', 6 * 1024 * 1024, 'grande.jpg : fichier de plus de 5 Mo.'],
  ])('refuse %s avant tout appel réseau', async (name, type, size, message) => {
    const api = await ready();
    select(file(name, type, size));
    expect(screen.getByText(message, { exact: false })).toBeInTheDocument();
    expect(api.uploadPhoto).not.toHaveBeenCalled();
  });

  it('refuse la sixième photo', async () => {
    const api = await ready();
    select(...Array.from({ length: 6 }, (_, i) => file(`p${i}.png`, 'image/png')));
    expect(screen.getByText('p5.png : 5 photos au plus par article.')).toBeInTheDocument();
    expect(api.uploadPhoto).toHaveBeenCalledTimes(5);
    await waitFor(() => expect(screen.getAllByText('Envoyée')).toHaveLength(5));
  });

  it('affiche la progression et bloque la soumission pendant l’envoi', async () => {
    let finish: (key: string) => void = () => undefined;
    const uploadPhoto = vi.fn((_file: File, onProgress: (ratio: number) => void) => {
      queueMicrotask(() => onProgress(0.4));
      return new Promise<string>((resolve) => (finish = resolve));
    });
    await ready(fakeApi({ uploadPhoto }));
    select(file('p.png', 'image/png'));
    await waitFor(() => expect(screen.getByRole('progressbar', { name: 'Envoi de p.png' })).toHaveValue(0.4));
    expect(screen.getByRole('button', { name: 'Envoi des photos en cours…' })).toBeDisabled();
    finish('k');
    expect(await screen.findByText('Envoyée')).toBeInTheDocument();
  });

  it.each([
    [new ApiError(0), 'L’envoi a échoué.'],
    [new ApiError(400), 'Photo refusée par le serveur.'],
    [new ApiError(401), 'Session expirée. Reconnectez-vous.'],
    [new ApiError(403), 'Votre compte ne peut pas envoyer de photos.'],
  ])('affiche l’échec d’envoi %s sur la photo', async (error, message) => {
    await ready(fakeApi({ uploadPhoto: vi.fn(async () => Promise.reject(error)) }));
    select(file('p.png', 'image/png'));
    expect(await screen.findByText(message)).toBeInTheDocument();
    submit();
    expect(screen.getByText('Une photo n’a pas été envoyée. Réessayez ou retirez-la.')).toBeInTheDocument();
  });

  it('permet de réessayer puis de retirer une photo', async () => {
    const uploadPhoto = vi.fn().mockRejectedValueOnce(new ApiError(0)).mockResolvedValue('k');
    await ready(fakeApi({ uploadPhoto }));
    select(file('p.png', 'image/png'));
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer l’envoi de p.png' }));
    expect(await screen.findByText('Envoyée')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retirer p.png' }));
    expect(screen.queryByText('Envoyée')).not.toBeInTheDocument();
  });

  it('soumet en centimes avec les clés des photos et annonce la publication', async () => {
    const api = await ready();
    select(file('p.png', 'image/png'));
    await screen.findByText('Envoyée');
    fill();
    submit();
    const heading = await screen.findByRole('heading', { name: 'Votre article est en vente' });
    expect(heading).toHaveFocus();
    expect(api.submitArticle).toHaveBeenCalledWith({ title: 'Pièce', description: 'Argent', categoryId: 'coins', priceCents: 4550, shippingCents: 400, photoKeys: ['key-1'] });
    expect(screen.getByRole('link', { name: 'Voir l’annonce' })).toHaveAttribute('href', '/articles/a9');
  });

  it('affiche les motifs de refus et conserve la saisie pour corriger', async () => {
    const submitArticle = vi.fn(async (): Promise<ReviewResult> => ({ id: 'a9', status: 'REFUSED', reasons: ['CONTACT_INFO_IN_DESCRIPTION', 'ABNORMAL_PRICE'] }));
    const api = await ready(fakeApi({ submitArticle }));
    select(file('p.png', 'image/png'));
    await screen.findByText('Envoyée');
    fill();
    submit();
    expect(await screen.findByText('La description contient une adresse e-mail ou un numéro de téléphone.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Corriger et soumettre à nouveau' }));
    expect(screen.getByLabelText('Titre')).toHaveValue('Pièce');

    // Non-régression : la 2e soumission corrige l'article a9 ; en créer un autre échouait (photo déjà rattachée).
    submit();
    await waitFor(() => expect(api.resubmitArticle).toHaveBeenCalledWith('a9', expect.objectContaining({ photoKeys: ['key-1'] })));
    expect(submitArticle).toHaveBeenCalledTimes(1);
  });

  it('annonce une mise en revue', async () => {
    const submitArticle = vi.fn(async (): Promise<ReviewResult> => ({ id: 'a9', status: 'MANUAL_REVIEW', reasons: ['PRICE_ABOVE_CATEGORY_MEDIAN'] }));
    await ready(fakeApi({ submitArticle }));
    select(file('p.png', 'image/png'));
    await screen.findByText('Envoyée');
    fill();
    submit();
    expect(await screen.findByRole('heading', { name: 'Votre article est en revue' })).toBeInTheDocument();
  });

  it.each([
    [new ApiError(400, ['title must be shorter']), 'title must be shorter'],
    [new ApiError(401), 'Votre session a expiré.'],
    [new ApiError(403), 'Votre compte n’a pas le rôle nécessaire'],
    [new ApiError(0), 'Votre saisie est conservée'],
  ])('affiche l’échec de soumission %s', async (error, message) => {
    await ready(fakeApi({ submitArticle: vi.fn(async () => Promise.reject(error)) }));
    select(file('p.png', 'image/png'));
    await screen.findByText('Envoyée');
    fill();
    submit();
    expect(await screen.findByText(message, { exact: false })).toBeInTheDocument();
  });

  it('signale une panne du chargement des catégories', async () => {
    open('/seller/new', fakeApi({ categories: vi.fn(async () => Promise.reject(new ApiError(0))) }), 'seller');
    expect(await screen.findByText('Le chargement a échoué')).toBeInTheDocument();
  });
});

describe('correction d’un article refusé', () => {
  const edit = (api = fakeApi()) => {
    open('/seller/articles/a2/edit', api, 'seller');
    return api;
  };

  it('préremplit le formulaire, rappelle les motifs et soumet la correction', async () => {
    const api = edit();
    expect(await screen.findByLabelText('Titre')).toHaveValue('Médaille');
    expect(screen.getByLabelText('Prix (€)')).toHaveValue('45,50');
    expect(screen.getByRole('img', { name: 'Aperçu de Photo 2' })).toHaveAttribute('src', refused.photoUrls[1]);
    expect(screen.getByText('La description contient une adresse e-mail ou un numéro de téléphone.')).toBeInTheDocument();
    await screen.findByRole('option', { name: 'Monnaies' });

    fireEvent.click(screen.getByRole('button', { name: 'Retirer Photo 1' }));
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Bel état' } });
    fireEvent.click(screen.getByRole('button', { name: 'Soumettre l’annonce' }));
    expect(await screen.findByRole('heading', { name: 'Votre article est en vente' })).toBeInTheDocument();
    expect(api.resubmitArticle).toHaveBeenCalledWith('a2', {
      title: 'Médaille',
      description: 'Bel état',
      categoryId: 'coins',
      priceCents: 4550,
      shippingCents: 300,
      photoKeys: ['k2'],
    });
    expect(api.submitArticle).not.toHaveBeenCalled();
  });

  it('explique qu’un article publié entre-temps ne se corrige plus (409)', async () => {
    edit(fakeApi({ resubmitArticle: vi.fn(async () => Promise.reject(new ApiError(409))) }));
    await screen.findByRole('option', { name: 'Monnaies' });
    fireEvent.click(screen.getByRole('button', { name: 'Soumettre l’annonce' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('n’est pas refusé');
  });

  it.each([
    ['déjà publié', { myArticle: vi.fn(async () => ({ ...refused, status: 'PUBLISHED' as const })) }, 'Cet article n’est pas refusé'],
    ['d’un autre vendeur', { myArticle: vi.fn(async () => Promise.reject(new ApiError(404))) }, 'ne vous appartient pas'],
    ['illisible', { myArticle: vi.fn(async () => Promise.reject(new ApiError(0))) }, 'Le chargement a échoué'],
  ])('n’ouvre pas le formulaire pour un article %s', async (_case, overrides, message) => {
    edit(fakeApi(overrides));
    expect(await screen.findByText(message, { exact: false })).toBeInTheDocument();
    expect(screen.queryByLabelText('Titre')).not.toBeInTheDocument();
  });

  it('traduit les catégories d’après leur identifiant', async () => {
    edit(fakeApi({ categories: vi.fn(async () => [{ id: 'montres', name: 'Montres' }]) }));
    await screen.findByRole('option', { name: 'Montres' });
    await i18n.changeLanguage('en');
    expect(await screen.findByRole('option', { name: 'Watches' })).toBeInTheDocument();
  });
});
