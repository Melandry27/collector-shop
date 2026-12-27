import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useApi } from '../api/api-context';
import { useQuery } from '../api/useQuery';
import { QueryError } from '../components/QueryError';
import { Reasons, StatusBadge } from '../components/StatusBadge';
import { formatDate, formatPrice } from '../format';

export function MyArticles() {
  const { t, i18n } = useTranslation();
  const api = useApi();
  const query = useQuery('my-articles', api.myArticles);

  return (
    <div className="page page-narrow">
      <div className="page-head">
        <h1>{t('myArticles.title')}</h1>
        <Link className="button" to="/seller/new">
          {t('nav.publish')}
        </Link>
      </div>
      {query.status === 'loading' && <p role="status">{t('myArticles.loading')}</p>}
      {query.status === 'error' && <QueryError error={query.error} retry={query.retry} />}
      {query.status === 'success' &&
        (query.data.length === 0 ? (
          <div className="state">
            <h2>{t('myArticles.emptyTitle')}</h2>
            <p>{t('myArticles.emptyBody')}</p>
          </div>
        ) : (
          <ul className="rows">
            {query.data.map((article) => (
              <li key={article.id}>
                <div className="row-main">
                  <h2>
                    {article.status === 'PUBLISHED' ? (
                      <Link to={`/articles/${article.id}`}>{article.title}</Link>
                    ) : (
                      article.title
                    )}
                  </h2>
                  <StatusBadge status={article.status} />
                </div>
                <p className="row-meta">
                  {formatPrice(article.priceCents, i18n.language)}
                  <time dateTime={article.updatedAt}>{formatDate(article.updatedAt, i18n.language)}</time>
                </p>
                <Reasons codes={article.reasons} />
                {article.status === 'REFUSED' && (
                  <Link
                    className="button button-secondary"
                    to={`/seller/articles/${article.id}/edit`}
                    aria-label={t('myArticles.fixArticle', { title: article.title })}
                  >
                    {t('myArticles.fix')}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        ))}
    </div>
  );
}
