import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AuthContext } from '../auth/auth-context';
import { fakeAuth } from '../auth/test-utils';
import { defaultConfig } from '../config';
import { ApiProvider } from './ApiProvider';
import { useApi } from './api-context';

describe('ApiProvider', () => {
  it('fournit un client API', () => {
    const { result } = renderHook(useApi, {
      wrapper: ({ children }) => (
        <AuthContext.Provider value={fakeAuth()}>
          <ApiProvider config={defaultConfig}>{children}</ApiProvider>
        </AuthContext.Provider>
      ),
    });
    expect(result.current.submitArticle).toBeTypeOf('function');
  });

  it('exige le fournisseur', () => {
    expect(() => renderHook(useApi)).toThrow(/ApiContext/);
  });
});
