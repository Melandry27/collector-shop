import { act, renderHook, waitFor } from '@testing-library/react';
import type { User, UserManager } from 'oidc-client-ts';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from './AuthProvider';
import { useAuth } from './auth-context';

const accessToken = `h.${btoa(JSON.stringify({ realm_access: { roles: ['seller'] } }))}.s`;
const user = (overrides: Record<string, unknown> = {}) =>
  ({
    access_token: accessToken,
    expired: false,
    profile: { name: 'Vendeur Démo' },
    state: { returnTo: '/seller' },
    ...overrides,
  }) as unknown as User;

function setup(stored: User | null | Error = null) {
  const handlers: Record<string, (value?: User) => void> = {};
  const manager = {
    events: {
      addUserLoaded: (h: (value?: User) => void) => void (handlers.loaded = h),
      addUserUnloaded: (h: () => void) => void (handlers.unloaded = h),
      addAccessTokenExpired: (h: () => void) => void (handlers.expired = h),
      removeUserLoaded: vi.fn(),
      removeUserUnloaded: vi.fn(),
      removeAccessTokenExpired: vi.fn(),
    },
    getUser: vi.fn(async () => {
      if (stored instanceof Error) throw stored;
      return stored;
    }),
    signinRedirect: vi.fn(async () => undefined),
    signoutRedirect: vi.fn(async () => undefined),
    removeUser: vi.fn(async () => undefined),
    signinCallback: vi.fn(async (): Promise<User | undefined> => user()),
  };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <AuthProvider manager={manager as unknown as UserManager}>{children}</AuthProvider>
  );
  return { manager, handlers, ...renderHook(useAuth, { wrapper }) };
}

describe('AuthProvider', () => {
  it('est anonyme sans session stockée', async () => {
    const { result } = setup();
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
  });

  it('est anonyme si la session est expirée ou illisible', async () => {
    const expired = setup(user({ expired: true }));
    await waitFor(() => expect(expired.result.current.status).toBe('anonymous'));
    const broken = setup(new Error('stockage'));
    await waitFor(() => expect(broken.result.current.status).toBe('anonymous'));
  });

  it('expose le nom et les rôles de la session', async () => {
    const { result } = setup(user());
    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    expect(result.current.name).toBe('Vendeur Démo');
    expect(result.current.roles).toEqual(['seller']);
    await expect(result.current.getAccessToken()).resolves.toBe(accessToken);
  });

  it('ne fournit pas de jeton sans session', async () => {
    const { result } = setup();
    await expect(result.current.getAccessToken()).resolves.toBeNull();
  });

  it('suit les événements de renouvellement et d’expiration', async () => {
    const { result, handlers } = setup();
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
    act(() => handlers.loaded?.(user()));
    expect(result.current.status).toBe('authenticated');
    act(() => handlers.expired?.());
    expect(result.current.status).toBe('anonymous');
  });

  it('transmet la page de retour à la connexion', async () => {
    const { result, manager } = setup();
    await act(() => result.current.login('/buyer'));
    expect(manager.signinRedirect).toHaveBeenCalledWith({ state: { returnTo: '/buyer' } });
    await act(() => result.current.login());
    expect(manager.signinRedirect).toHaveBeenLastCalledWith({ state: { returnTo: '/' } });
  });

  it('signale Keycloak injoignable à la connexion', async () => {
    const { result, manager } = setup();
    manager.signinRedirect.mockRejectedValueOnce(new Error('réseau'));
    await act(() => result.current.login());
    expect(result.current.unavailable).toBe(true);
  });

  it('ferme la session locale même si la déconnexion distante échoue', async () => {
    const { result, manager } = setup(user());
    await act(() => result.current.logout());
    expect(manager.removeUser).not.toHaveBeenCalled();
    manager.signoutRedirect.mockRejectedValueOnce(new Error('réseau'));
    await act(() => result.current.logout());
    expect(manager.removeUser).toHaveBeenCalled();
  });

  it('n’échange le code d’autorisation qu’une fois', async () => {
    const { result, manager } = setup();
    let paths: string[] = [];
    await act(async () => {
      paths = await Promise.all([result.current.completeLogin(), result.current.completeLogin()]);
    });
    expect(paths).toEqual(['/seller', '/seller']);
    expect(manager.signinCallback).toHaveBeenCalledTimes(1);
  });

  it('rejette un retour de connexion sans utilisateur', async () => {
    const { result, manager } = setup();
    manager.signinCallback.mockResolvedValueOnce(undefined);
    await expect(result.current.completeLogin()).rejects.toThrow();
  });

  it('refuse d’être utilisé hors du fournisseur', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(useAuth)).toThrow(/AuthProvider/);
  });
});
