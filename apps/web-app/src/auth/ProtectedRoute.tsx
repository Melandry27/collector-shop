import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { useAuth } from './auth-context';
import type { Role } from './roles';

interface ProtectedRouteProps {
  role: Role;
  children: ReactNode;
}

/** Garde d'affichage : invitation à se connecter sans session, refus si le rôle manque. */
export function ProtectedRoute({ role, children }: ProtectedRouteProps) {
  const { status, roles, login } = useAuth();
  const { t } = useTranslation();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <p className="notice" role="status">
        {t('auth.checking')}
      </p>
    );
  }
  if (status === 'anonymous') {
    return (
      <div className="notice">
        <h1>{t('auth.required.title')}</h1>
        <p>{t(`auth.required.${role}`)}</p>
        <button
          type="button"
          className="button"
          onClick={() => void login(location.pathname + location.search)}
        >
          {t('auth.login')}
        </button>
      </div>
    );
  }
  if (!roles.includes(role)) {
    return (
      <div className="notice">
        <h1>{t('auth.forbidden.title')}</h1>
        <p>{t(`auth.forbidden.${role}`)}</p>
        <Link className="button" to="/">
          {t('nav.backHome')}
        </Link>
      </div>
    );
  }
  return children;
}
