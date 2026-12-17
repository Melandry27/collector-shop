import type { User, UserManager } from 'oidc-client-ts';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AuthContext, type AuthContextValue } from './auth-context';
import { safeReturnTo } from './oidc';
import { rolesFromAccessToken } from './roles';

interface AuthProviderProps {
  manager: UserManager;
  children: ReactNode;
}

export function AuthProvider({ manager, children }: AuthProviderProps) {
  // `undefined` : lecture de la session en cours ; `null` : personne n'est connecté.
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [unavailable, setUnavailable] = useState(false);
  // Un code d'autorisation ne s'échange qu'une fois, or StrictMode rejoue les effets.
  const completion = useRef<Promise<string> | null>(null);

  useEffect(() => {
    let active = true;
    const loaded = (next: User) => setUser(next);
    const cleared = () => setUser(null);
    manager.events.addUserLoaded(loaded);
    manager.events.addUserUnloaded(cleared);
    manager.events.addAccessTokenExpired(cleared);
    manager
      .getUser()
      .then((stored) => {
        if (active) setUser((current) => current ?? (stored && !stored.expired ? stored : null));
      })
      .catch(() => {
        if (active) setUser(null);
      });
    return () => {
      active = false;
      manager.events.removeUserLoaded(loaded);
      manager.events.removeUserUnloaded(cleared);
      manager.events.removeAccessTokenExpired(cleared);
    };
  }, [manager]);

  const getAccessToken = useCallback(async () => {
    const current = await manager.getUser();
    return current && !current.expired ? current.access_token : null;
  }, [manager]);

  const value = useMemo<AuthContextValue>(() => {
    const profile = user?.profile;
    return {
      status: user === undefined ? 'loading' : user ? 'authenticated' : 'anonymous',
      name: profile?.name ?? profile?.preferred_username ?? null,
      roles: user ? rolesFromAccessToken(user.access_token) : [],
      unavailable,
      login: async (returnTo) => {
        setUnavailable(false);
        const target = returnTo ?? window.location.pathname + window.location.search;
        try {
          await manager.signinRedirect({ state: { returnTo: target } });
        } catch {
          setUnavailable(true);
        }
      },
      logout: async () => {
        setUnavailable(false);
        try {
          await manager.signoutRedirect();
        } catch {
          // Keycloak injoignable : la session locale est fermée quand même.
          await manager.removeUser();
          setUnavailable(true);
        }
      },
      completeLogin: () => {
        completion.current ??= manager.signinCallback().then((signedIn) => {
          if (!signedIn) throw new Error('Réponse de connexion sans utilisateur');
          setUser(signedIn);
          return safeReturnTo((signedIn.state as { returnTo?: unknown } | undefined)?.returnTo);
        });
        return completion.current;
      },
      getAccessToken,
    };
  }, [manager, user, unavailable, getAccessToken]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
