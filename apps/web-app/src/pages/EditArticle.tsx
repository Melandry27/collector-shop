import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { useApi } from '../api/api-context';
import { ApiError } from '../api/client';
import { useQuery } from '../api/useQuery';
import { QueryError } from '../components/QueryError';
import { ArticleForm } from './Publish';

/** Correction d'un article refusé : formulaire prérempli, puis nouveau contrôle automatique. */
export function EditArticle() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const api = useApi();
  const query = useQuery(`my-article:${id}`, () => api.myArticle(id));

  if (query.status === 'success' && query.data.status === 'REFUSED') return <ArticleForm article={query.data} />;

  const notFound = query.status === 'error' && query.error instanceof ApiError && query.error.status === 404;
  return (
    <div className="page page-form">
      <h1>{t('edit.title')}</h1>
      {query.status === 'loading' && <p role="status">{t('detail.loading')}</p>}
      {query.status === 'error' && !notFound && <QueryError error={query.error} retry={query.retry} />}
      {(notFound || query.status === 'success') && (
        <div className="state">
          <p>{t(notFound ? 'edit.notFound' : 'edit.notRefused')}</p>
          <Link className="button button-secondary" to="/seller">
            {t('nav.myArticles')}
          </Link>
        </div>
      )}
    </div>
  );
}
