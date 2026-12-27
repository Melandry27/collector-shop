import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { categoryLabel } from '../categories';
import { useApi } from '../api/api-context';
import type { Category } from '../api/types';
import { useQuery } from '../api/useQuery';
import { QueryError } from '../components/QueryError';

export function Interests() {
  const { t } = useTranslation();
  const api = useApi();
  const query = useQuery('interests', () => Promise.all([api.categories(), api.interests()]));

  return (
    <div className="page page-form">
      <h1>{t('interests.title')}</h1>
      <p className="lead">{t('interests.intro')}</p>
      {query.status === 'loading' && <p role="status">{t('interests.loading')}</p>}
      {query.status === 'error' && <QueryError error={query.error} retry={query.retry} />}
      {query.status === 'success' && (
        <InterestsForm categories={query.data[0]} initial={query.data[1].categoryIds} />
      )}
    </div>
  );
}

function InterestsForm({ categories, initial }: { categories: Category[]; initial: string[] }) {
  const { t } = useTranslation();
  const api = useApi();
  const [selected, setSelected] = useState(() => new Set(initial));
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  const toggle = (id: string) => {
    setStatus('idle');
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setStatus('saving');
    try {
      await api.saveInterests({ categoryIds: [...selected] });
      setStatus('saved');
    } catch {
      setStatus('error');
    }
  };

  return (
    <form onSubmit={(event) => void save(event)}>
      <fieldset className="choices" disabled={status === 'saving'}>
        <legend>{t('interests.legend')}</legend>
        {categories.map((category) => (
          <label key={category.id}>
            <input type="checkbox" checked={selected.has(category.id)} onChange={() => toggle(category.id)} />
            {categoryLabel(t, category)}
          </label>
        ))}
      </fieldset>
      <button type="submit" className="button" disabled={status === 'saving'}>
        {t(status === 'saving' ? 'interests.saving' : 'interests.save')}
      </button>
      <p className="form-status" role="status">
        {status === 'saved' && t('interests.saved')}
      </p>
      {status === 'error' && (
        <p className="alert" role="alert">
          {t('interests.saveFailed')}
        </p>
      )}
    </form>
  );
}
