import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App as Routed } from './App';
import { ApiContext } from './api/api-context';
import type { Api } from './api/client';
import { fakeAuth, renderWithAuth } from './auth/test-utils';
import { STORAGE_KEY, initialLanguage } from './i18n';

const pending = () => new Promise<never>(() => undefined);
const api = new Proxy({} as Api, { get: () => pending });
const App = () => (
  <ApiContext.Provider value={api}>
    <Routed />
  </ApiContext.Provider>
);

describe('App', () => {
  it('propose la connexion à un visiteur, sans lien vers les espaces privés', () => {
    const auth = fakeAuth();
    renderWithAuth(<App />, auth);
    fireEvent.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(auth.login).toHaveBeenCalled();
    expect(screen.queryByRole('link', { name: 'Mes articles' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Notifications' })).not.toBeInTheDocument();
  });

  it.each([
    ['seller', 'Mes articles', 'Notifications'],
    ['buyer', 'Notifications', 'Mes articles'],
  ] as const)('rôle %s : affiche « %s » et pas « %s »', (role, shown, hidden) => {
    renderWithAuth(<App />, fakeAuth({ status: 'authenticated', roles: [role] }), `/${role}`);
    expect(screen.getByRole('heading', { level: 1, name: shown })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: hidden })).not.toBeInTheDocument();
  });

  it('déconnecte', () => {
    const auth = fakeAuth({ status: 'authenticated', name: 'Démo' });
    renderWithAuth(<App />, auth);
    fireEvent.click(screen.getByRole('button', { name: 'Se déconnecter' }));
    expect(auth.logout).toHaveBeenCalled();
  });

  it('annonce un service de connexion indisponible', () => {
    renderWithAuth(<App />, fakeAuth({ unavailable: true }));
    expect(screen.getByRole('alert')).toHaveTextContent('ne répond pas');
  });

  it('affiche une page introuvable', () => {
    renderWithAuth(<App />, fakeAuth(), '/inconnu');
    expect(screen.getByRole('heading', { name: 'Page introuvable' })).toBeInTheDocument();
  });

  it('déplace le focus sur le contenu après une navigation', () => {
    renderWithAuth(<App />, fakeAuth(), '/inconnu');
    fireEvent.click(screen.getByRole('link', { name: 'Retour au catalogue' }));
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('bascule en anglais et conserve le choix (US-09)', async () => {
    renderWithAuth(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'EN' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument());
    expect(document.documentElement.lang).toBe('en');
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe('en');
    expect(initialLanguage()).toBe('en');
  });
});

describe('retour de connexion', () => {
  it('ramène à la page demandée', async () => {
    renderWithAuth(
      <App />,
      fakeAuth({ completeLogin: vi.fn(async () => '/inconnu') }),
      '/callback',
    );
    expect(await screen.findByRole('heading', { name: 'Page introuvable' })).toBeInTheDocument();
  });

  it('propose de réessayer en cas d’échec', async () => {
    const auth = fakeAuth({ completeLogin: vi.fn(async () => Promise.reject(new Error('expiré'))) });
    renderWithAuth(<App />, auth, '/callback');
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }));
    expect(auth.login).toHaveBeenCalledWith('/');
  });
});

describe('clés de traduction', () => {
  const keys = (value: object, prefix = ''): string[] =>
    Object.entries(value).flatMap(([key, child]) =>
      typeof child === 'object' ? keys(child as object, `${prefix}${key}.`) : [`${prefix}${key}`],
    );

  it('sont identiques en français et en anglais', async () => {
    const [fr, en] = await Promise.all([import('./i18n/fr.json'), import('./i18n/en.json')]);
    expect(keys(en.default).sort()).toEqual(keys(fr.default).sort());
  });
});
