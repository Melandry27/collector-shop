import { createContext, useContext } from 'react';
import type { Role } from './roles';

export type AuthStatus = 'loading' | 'anonymous' | 'authenticated';

export interface AuthContextValue {
  status: AuthStatus;
  name: string | null;
  roles: Role[];
  /** Vrai si le dernier appel à Keycloak (connexion ou déconnexion) n'a pas abouti. */
  unavailable: boolean;
  login: (returnTo?: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Termine le flux sur /callback et renvoie le chemin de retour. */
  completeLogin: () => Promise<string>;
  getAccessToken: () => Promise<string | null>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth doit être utilisé sous <AuthProvider>');
  return value;
}
