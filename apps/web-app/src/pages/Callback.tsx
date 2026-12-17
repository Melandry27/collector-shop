import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useAuth } from '../auth/auth-context';

export function Callback() {
  const { t } = useTranslation();
  const { completeLogin, login } = useAuth();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    completeLogin()
      .then((returnTo) => {
        if (active) void navigate(returnTo, { replace: true });
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [completeLogin, navigate]);

  if (!failed) {
    return (
      <p className="notice" role="status">
        {t('auth.callback.pending')}
      </p>
    );
  }
  return (
    <div className="notice" role="alert">
      <h1>{t('auth.callback.failedTitle')}</h1>
      <p>{t('auth.callback.failedBody')}</p>
      <button type="button" className="button" onClick={() => void login('/')}>
        {t('auth.callback.retry')}
      </button>
    </div>
  );
}
