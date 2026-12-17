import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { AuthContext, type AuthContextValue } from './auth-context';

export function fakeAuth(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    status: 'anonymous',
    name: null,
    roles: [],
    unavailable: false,
    login: vi.fn(async () => undefined),
    logout: vi.fn(async () => undefined),
    completeLogin: vi.fn(async () => '/'),
    getAccessToken: vi.fn(async () => null),
    ...overrides,
  };
}

export function renderWithAuth(ui: ReactNode, auth = fakeAuth(), path = '/') {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
    </AuthContext.Provider>,
  );
}
