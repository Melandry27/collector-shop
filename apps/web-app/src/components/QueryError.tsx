import { useTranslation } from 'react-i18next';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/auth-context';

/** Échec d'une lecture : session expirée, rôle refusé, ou erreur avec nouvelle tentative. */
export function QueryError({ error, retry }: { error: unknown; retry: () => void }) {
  const { t } = useTranslation();
  const { login } = useAuth();
  const status = error instanceof ApiError ? error.status : null;

  if (status === 401) {
    return (
      <div className="state" role="alert">
        <h2>{t('errors.sessionTitle')}</h2>
        <p>{t('errors.sessionBody')}</p>
        <button type="button" className="button" onClick={() => void login()}>
          {t('auth.login')}
        </button>
      </div>
    );
  }
  if (status === 403) {
    return (
      <div className="state" role="alert">
        <h2>{t('auth.forbidden.title')}</h2>
        <p>{t('errors.forbiddenBody')}</p>
      </div>
    );
  }
  return (
    <div className="state" role="alert">
      <h2>{t('errors.loadTitle')}</h2>
      <p>{t('errors.loadBody')}</p>
      <button type="button" className="button button-secondary" onClick={retry}>
        {t('errors.retry')}
      </button>
    </div>
  );
}
