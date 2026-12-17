import { useMemo, type ReactNode } from 'react';
import { useAuth } from '../auth/auth-context';
import type { AppConfig } from '../config';
import { ApiContext } from './api-context';
import { createApi } from './client';

export function ApiProvider({ config, children }: { config: AppConfig; children: ReactNode }) {
  const { getAccessToken } = useAuth();
  // `getAccessToken` est stable : une seule instance du client, le jeton est relu à chaque appel.
  const api = useMemo(() => createApi(config, getAccessToken), [config, getAccessToken]);
  return <ApiContext.Provider value={api}>{children}</ApiContext.Provider>;
}
