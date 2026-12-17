import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { useApi } from '../api/api-context';
import { ApiError } from '../api/client';
import { useQuery } from '../api/useQuery';
import { Photo } from '../components/Photo';
import { QueryError } from '../components/QueryError';
import { formatPrice } from '../format';

export function ArticleDetailPage() {
  const { id = '' } = useParams();
  const { t, i18n } = useTranslation();
  const api = useApi();
  const query = useQuery(`article:${id}`, () => api.article(id));
  const [selected, setSelected] = useState(0);

  if (query.status === 'loading') {
    return (
      <p className="notice" role="status">
        {t('detail.loading')}
      </p>
    );
  }
  if (query.status === 'error') {
    if (query.error instanceof ApiError && query.error.status === 404) {
      return (
        <div className="notice">
          <h1>{t('detail.goneTitle')}</h1>
          <p>{t('detail.goneBody')}</p>
          <Link className="button" to="/">
            {t('detail.back')}
          </Link>
        </div>
      );
    }
    return (
      <div className="page">
        <QueryError error={query.error} retry={query.retry} />
      </div>
    );
  }

  const article = query.data;
  const price = (cents: number) => formatPrice(cents, i18n.language);
  return (
    <div className="page">
      <p>
        <Link className="back" to="/">
          {t('detail.back')}
        </Link>
      </p>
      <div className="detail">
        <div>
          <Photo
            eager
            src={article.photoUrls[selected]}
            alt={t('detail.photoAlt', { title: article.title, n: selected + 1 })}
          />
          {article.photoUrls.length > 1 && (
            <ul className="thumbs">
              {article.photoUrls.map((url, index) => (
                <li key={url}>
                  <button
                    type="button"
                    aria-pressed={index === selected}
                    aria-label={t('detail.showPhoto', { n: index + 1 })}
                    onClick={() => setSelected(index)}
                  >
                    <Photo src={url} alt="" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h1>{article.title}</h1>
          <p className="price price-large">{price(article.priceCents)}</p>
          <dl className="amounts">
            <div>
              <dt>{t('detail.shipping')}</dt>
              <dd>{price(article.shippingCents)}</dd>
            </div>
            <div>
              <dt>{t('detail.total')}</dt>
              <dd>{price(article.priceCents + article.shippingCents)}</dd>
            </div>
          </dl>
          <h2>{t('detail.description')}</h2>
          <p className="description">{article.description}</p>
        </div>
      </div>
    </div>
  );
}
