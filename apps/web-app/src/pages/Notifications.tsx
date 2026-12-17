import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useApi } from '../api/api-context';
import { useQuery } from '../api/useQuery';
import { QueryError } from '../components/QueryError';
import { formatDate, formatPrice } from '../format';

export function Notifications() {
  const { t, i18n } = useTranslation();
  const api = useApi();
  const query = useQuery('notifications', api.notifications);
  const [read, setRead] = useState<ReadonlySet<string>>(new Set());
  const [failed, setFailed] = useState(false);

  const markRead = async (id: string) => {
    setFailed(false);
    try {
      await api.markNotificationRead(id);
      setRead((current) => new Set(current).add(id));
    } catch {
      setFailed(true);
    }
  };

  return (
    <div className="page page-narrow">
      <div className="page-head">
        <h1>{t('notifications.title')}</h1>
        <Link className="button button-secondary" to="/buyer/interests">
          {t('nav.interests')}
        </Link>
      </div>
      {failed && (
        <p className="alert" role="alert">
          {t('notifications.markFailed')}
        </p>
      )}
      {query.status === 'loading' && <p role="status">{t('notifications.loading')}</p>}
      {query.status === 'error' && <QueryError error={query.error} retry={query.retry} />}
      {query.status === 'success' &&
        (query.data.length === 0 ? (
          <div className="state">
            <h2>{t('notifications.emptyTitle')}</h2>
            <p>{t('notifications.emptyBody')}</p>
          </div>
        ) : (
          <ul className="rows">
            {query.data.map((notification) => {
              const unread = !notification.read && !read.has(notification.id);
              return (
                <li key={notification.id} className={unread ? 'unread' : undefined}>
                  <div className="row-main">
                    <h2>
                      <Link to={`/articles/${notification.articleId}`}>{notification.title}</Link>
                    </h2>
                    {unread && <span className="badge badge-new">{t('notifications.new')}</span>}
                  </div>
                  <p className="row-meta">
                    {formatPrice(notification.priceCents, i18n.language)}
                    <time dateTime={notification.createdAt}>
                      {formatDate(notification.createdAt, i18n.language)}
                    </time>
                  </p>
                  {unread && (
                    <button type="button" className="button button-secondary" onClick={() => void markRead(notification.id)}>
                      {t('notifications.markRead')}
                      <span className="visually-hidden"> : {notification.title}</span>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        ))}
    </div>
  );
}
