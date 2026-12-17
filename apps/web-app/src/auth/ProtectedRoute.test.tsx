import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProtectedRoute } from './ProtectedRoute';
import { fakeAuth, renderWithAuth } from './test-utils';

const guarded = (
  <ProtectedRoute role="seller">
    <p>contenu vendeur</p>
  </ProtectedRoute>
);

describe('ProtectedRoute', () => {
  it('attend la lecture de la session sans montrer le contenu', () => {
    renderWithAuth(guarded, fakeAuth({ status: 'loading' }));
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByText('contenu vendeur')).not.toBeInTheDocument();
  });

  it('invite un visiteur à se connecter et conserve la page demandée', () => {
    const auth = fakeAuth();
    renderWithAuth(guarded, auth, '/seller?tab=1');
    expect(screen.queryByText('contenu vendeur')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(auth.login).toHaveBeenCalledWith('/seller?tab=1');
  });

  it.each([[['buyer']], [['admin']], [[]]] as const)('refuse les rôles %j', (roles) => {
    renderWithAuth(guarded, fakeAuth({ status: 'authenticated', roles: [...roles] }));
    expect(screen.getByRole('heading', { name: 'Accès réservé' })).toBeInTheDocument();
    expect(screen.queryByText('contenu vendeur')).not.toBeInTheDocument();
  });

  it('affiche le contenu avec le bon rôle', () => {
    renderWithAuth(guarded, fakeAuth({ status: 'authenticated', roles: ['seller'] }));
    expect(screen.getByText('contenu vendeur')).toBeInTheDocument();
  });
});
