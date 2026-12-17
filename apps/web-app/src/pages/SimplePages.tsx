import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

export function Home() {
  const { t } = useTranslation();
  return (
    <div className="page">
      <h1>{t('home.title')}</h1>
      <p className="lead">{t('home.intro')}</p>
    </div>
  );
}

export function Space({ kind }: { kind: 'seller' | 'buyer' }) {
  const { t } = useTranslation();
  return (
    <div className="page">
      <h1>{t(`${kind}.title`)}</h1>
      <p className="lead">{t(`${kind}.intro`)}</p>
    </div>
  );
}

export function NotFound() {
  const { t } = useTranslation();
  return (
    <div className="notice">
      <h1>{t('notFound.title')}</h1>
      <p>{t('notFound.body')}</p>
      <Link className="button" to="/">
        {t('nav.backHome')}
      </Link>
    </div>
  );
}
