import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { categoryLabel } from '../categories';
import { useApi } from '../api/api-context';
import { useQuery } from '../api/useQuery';
import { Photo } from '../components/Photo';
import { QueryError } from '../components/QueryError';
import { formatPrice } from '../format';

export const PAGE_SIZE = 12;

export function Catalog() {
  const { t, i18n } = useTranslation();
  const api = useApi();
  const [params, setParams] = useSearchParams();
  const categoryId = params.get('category') ?? '';
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1);

  const categories = useQuery('categories', api.categories);
  const articles = useQuery(`articles:${categoryId}:${page}`, () =>
    api.articles({ categoryId: categoryId || undefined, page, pageSize: PAGE_SIZE }),
  );

  const go = (category: string, nextPage: number) => {
    const next = new URLSearchParams();
    if (category) next.set('category', category);
    if (nextPage > 1) next.set('page', String(nextPage));
    setParams(next);
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{t('home.title')}</h1>
          <p className="lead">{t('home.intro')}</p>
        </div>
        <label className="field field-inline">
          <span>{t('catalog.category')}</span>
          <select value={categoryId} onChange={(event) => go(event.target.value, 1)}>
            <option value="">{t('catalog.allCategories')}</option>
            {categories.status === 'success' &&
              categories.data.map((category) => (
                <option key={category.id} value={category.id}>
                  {categoryLabel(t, category)}
                </option>
              ))}
          </select>
        </label>
      </div>

      {articles.status === 'loading' && (
        <div role="status">
          <span className="visually-hidden">{t('catalog.loading')}</span>
          <div className="grid" aria-hidden="true">
            {Array.from({ length: 4 }, (_, index) => (
              <span key={index} className="photo skeleton" />
            ))}
          </div>
        </div>
      )}
      {articles.status === 'error' && <QueryError error={articles.error} retry={articles.retry} />}
      {articles.status === 'success' &&
        (articles.data.items.length === 0 ? (
          <div className="state">
            <h2>{t('catalog.emptyTitle')}</h2>
            <p>{t(categoryId ? 'catalog.emptyCategory' : 'catalog.emptyAll')}</p>
            {(categoryId || page > 1) && (
              <button type="button" className="button button-secondary" onClick={() => go('', 1)}>
                {t('catalog.showAll')}
              </button>
            )}
          </div>
        ) : (
          <>
            <p className="count" role="status">
              {t('catalog.count', { count: articles.data.total })}
            </p>
            <ul className="grid">
              {articles.data.items.map((article) => (
                <li key={article.id} className="tile">
                  <Photo src={article.photoUrls[0]} alt="" />
                  <h2>
                    <Link to={`/articles/${article.id}`}>{article.title}</Link>
                  </h2>
                  <p className="price">{formatPrice(article.priceCents, i18n.language)}</p>
                  <p className="shipping">
                    {article.shippingCents === 0
                      ? t('catalog.freeShipping')
                      : t('catalog.shipping', { price: formatPrice(article.shippingCents, i18n.language) })}
                  </p>
                </li>
              ))}
            </ul>
            {articles.data.total > PAGE_SIZE && (
              <nav className="pager" aria-label={t('catalog.pagination')}>
                <button type="button" className="button button-secondary" disabled={page <= 1} onClick={() => go(categoryId, page - 1)}>
                  {t('catalog.previous')}
                </button>
                <span>{t('catalog.page', { page, pages: Math.ceil(articles.data.total / PAGE_SIZE) })}</span>
                <button type="button" className="button button-secondary" disabled={page * PAGE_SIZE >= articles.data.total} onClick={() => go(categoryId, page + 1)}>
                  {t('catalog.next')}
                </button>
              </nav>
            )}
          </>
        ))}
    </div>
  );
}
