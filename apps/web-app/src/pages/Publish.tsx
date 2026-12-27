import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useApi } from '../api/api-context';
import { ApiError } from '../api/client';
import { PHOTO_TYPES, type ReviewResult, type SellerArticleDetail } from '../api/types';
import { useQuery } from '../api/useQuery';
import { QueryError } from '../components/QueryError';
import { Reasons, StatusBadge } from '../components/StatusBadge';
import { categoryLabel } from '../categories';
import { formatEuros, parseEuros } from '../format';
import { usePhotoUploads, type PhotoItem } from './usePhotoUploads';

type FieldName = 'photos' | 'title' | 'category' | 'description' | 'price' | 'shipping';
type Errors = Partial<Record<FieldName, string>>;
const FIELD_ORDER: FieldName[] = ['photos', 'title', 'category', 'description', 'price', 'shipping'];

export function Publish() {
  return <ArticleForm />;
}

/** Formulaire de publication ou, avec `article`, de correction d'un article refusé. */
export function ArticleForm({ article }: Readonly<{ article?: SellerArticleDetail }>) {
  const { t } = useTranslation();
  const api = useApi();
  const categories = useQuery('categories', api.categories);
  const { photos, rejections, add, remove, retry } = usePhotoUploads(
    article?.photoKeys.map((key, index) => ({
      key,
      url: article.photoUrls[index] ?? '',
      name: t('edit.photoName', { n: index + 1 }),
    })),
  );
  const [values, setValues] = useState(() => ({
    title: article?.title ?? '',
    category: article?.categoryId ?? '',
    description: article?.description ?? '',
    price: article ? formatEuros(article.priceCents) : '',
    shipping: article ? formatEuros(article.shippingCents) : '',
  }));
  // Article déjà enregistré et refusé : la soumission suivante le corrige au lieu d'en créer un autre.
  const [refusedId, setRefusedId] = useState(article?.id);
  const [errors, setErrors] = useState<Errors>({});
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string[] | null>(null);
  const [result, setResult] = useState<ReviewResult | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const outcome = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (result) outcome.current?.focus();
  }, [result]);

  const uploading = photos.some((photo) => photo.status === 'uploading');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending || uploading) return;
    const price = parseEuros(values.price);
    const shipping = parseEuros(values.shipping);
    const photoKeys = photos.flatMap((photo) => (photo.status === 'done' ? [photo.key] : []));
    // Validation de forme seulement : accepter ou refuser l'annonce appartient au contrôle automatique.
    const found: Errors = {};
    if (photos.some((photo) => photo.status === 'failed')) found.photos = 'publish.errors.photosFailed';
    else if (photoKeys.length === 0) found.photos = 'publish.errors.photosRequired';
    if (!values.title.trim()) found.title = 'publish.errors.title';
    if (!values.category) found.category = 'publish.errors.category';
    if (!values.description.trim()) found.description = 'publish.errors.description';
    if (price === null) found.price = 'publish.errors.price';
    if (shipping === null) found.shipping = 'publish.errors.shipping';
    setErrors(found);
    setFailure(null);
    const first = FIELD_ORDER.find((name) => found[name]);
    if (first || price === null || shipping === null) {
      form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }

    setSending(true);
    try {
      const submission = {
        title: values.title.trim(),
        description: values.description.trim(),
        categoryId: values.category,
        priceCents: price,
        shippingCents: shipping,
        photoKeys,
      };
      const review = refusedId ? await api.resubmitArticle(refusedId, submission) : await api.submitArticle(submission);
      setRefusedId(review.id);
      setResult(review);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setFailure([t('errors.sessionBody')]);
      else if (error instanceof ApiError && error.status === 403) setFailure([t('errors.forbiddenBody')]);
      else if (error instanceof ApiError && error.status === 400 && error.messages.length) setFailure(error.messages);
      else if (error instanceof ApiError && error.status === 409) setFailure([t('edit.notRefused')]);
      else setFailure([t('publish.errors.network')]);
    } finally {
      setSending(false);
    }
  };

  if (result) {
    return (
      <div className="page page-form">
        <div className="outcome">
          <StatusBadge status={result.status} />
          <h1 ref={outcome} tabIndex={-1}>
            {t(`publish.outcome.${result.status}.title`)}
          </h1>
          <p>{t(`publish.outcome.${result.status}.body`)}</p>
          <Reasons codes={result.reasons} />
          <div className="actions">
            {result.status === 'REFUSED' && (
              <button type="button" className="button" onClick={() => setResult(null)}>
                {t('publish.outcome.fix')}
              </button>
            )}
            {result.status === 'PUBLISHED' && (
              <Link className="button" to={`/articles/${result.id}`}>
                {t('publish.outcome.view')}
              </Link>
            )}
            <Link className="button button-secondary" to="/seller">
              {t('nav.myArticles')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const field = (name: Exclude<FieldName, 'photos'>) => ({
    name,
    id: `field-${name}`,
    value: values[name],
    required: true,
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `error-${name}` : undefined,
    onChange: (event: { target: { value: string } }) => {
      setValues({ ...values, [name]: event.target.value });
      if (errors[name]) setErrors({ ...errors, [name]: undefined });
    },
  });
  const message = (name: FieldName) => {
    const key = errors[name];
    return (
      key && (
        <span className="field-error" id={`error-${name}`} role="alert">
          {t(key)}
        </span>
      )
    );
  };

  return (
    <div className="page page-form">
      <h1>{t(article ? 'edit.title' : 'publish.title')}</h1>
      <p className="lead">{t(article ? 'edit.intro' : 'publish.intro')}</p>
      {article && <Reasons codes={article.reasons} />}
      {categories.status === 'error' && <QueryError error={categories.error} retry={categories.retry} />}
      <form ref={form} noValidate onSubmit={(event) => void submit(event)}>
        <div className="field">
          <span className="field-label" id="label-photos">
            {t('publish.photos')}
          </span>
          <span className="hint" id="hint-photos">
            {t('publish.photosHint')}
          </span>
          <span className="file-control">
          <input
            id="field-photos"
            name="photos"
            type="file"
            aria-labelledby="label-photos"
            multiple
            accept={PHOTO_TYPES.join(',')}
            aria-invalid={errors.photos ? true : undefined}
            aria-describedby={errors.photos ? 'hint-photos error-photos' : 'hint-photos'}
            onChange={(event) => {
              add(Array.from(event.target.files ?? []));
              setErrors({ ...errors, photos: undefined });
              event.target.value = '';
            }}
          />
          <label className="button button-secondary" htmlFor="field-photos" aria-hidden="true">
            {t('publish.choosePhotos')}
          </label>
          </span>
          {message('photos')}
          {rejections.length > 0 && (
            <ul className="rejections" role="alert">
              {rejections.map((rejection, index) => (
                <li key={`${rejection.name}-${index}`}>
                  {t(`publish.rejected.${rejection.reason}`, { name: rejection.name })}
                </li>
              ))}
            </ul>
          )}
          {photos.length > 0 && (
            <ul className="uploads">
              {photos.map((photo) => (
                <PhotoTile key={photo.id} photo={photo} onRemove={() => remove(photo.id)} onRetry={() => photo.file && retry(photo.id, photo.file)} />
              ))}
            </ul>
          )}
        </div>
        <div className="field">
          <label htmlFor="field-title">{t('publish.name')}</label>
          <input {...field('title')} />
          {message('title')}
        </div>
        <div className="field">
          <label htmlFor="field-category">{t('catalog.category')}</label>
          <select {...field('category')}>
            <option value="">{t('publish.chooseCategory')}</option>
            {categories.status === 'success' &&
              categories.data.map((category) => (
                <option key={category.id} value={category.id}>
                  {categoryLabel(t, category)}
                </option>
              ))}
          </select>
          {message('category')}
        </div>
        <div className="field">
          <label htmlFor="field-description">{t('publish.description')}</label>
          <textarea rows={6} {...field('description')} />
          {message('description')}
        </div>
        <div className="field-pair">
          <div className="field">
            <label htmlFor="field-price">{t('publish.price')}</label>
            <input inputMode="decimal" {...field('price')} />
            {message('price')}
          </div>
          <div className="field">
            <label htmlFor="field-shipping">{t('publish.shipping')}</label>
            <input inputMode="decimal" {...field('shipping')} />
            {message('shipping')}
          </div>
        </div>
        {failure && (
          <div className="alert" role="alert">
            {failure.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        )}
        <div className="actions">
          <button type="submit" className="button" disabled={sending || uploading}>
            {t(sending ? 'publish.sending' : uploading ? 'publish.waitingPhotos' : 'publish.submit')}
          </button>
        </div>
      </form>
    </div>
  );
}

function PhotoTile({ photo, onRemove, onRetry }: { photo: PhotoItem; onRemove: () => void; onRetry: () => void }) {
  const { t } = useTranslation();
  const { name } = photo;
  return (
    <li className={`upload upload-${photo.status}`}>
      <img className="photo" src={photo.previewUrl} alt={t('publish.preview', { name })} />
      <span className="upload-name">{name}</span>
      {photo.status === 'uploading' && (
        <progress value={photo.progress} max={1} aria-label={t('publish.uploading', { name })} />
      )}
      {photo.status === 'done' && <span className="upload-done">{t('publish.uploaded')}</span>}
      {photo.status === 'failed' && (
        <span className="field-error" role="alert">
          {t(`publish.uploadFailed.${photo.error}`)}
        </span>
      )}
      <span className="upload-actions">
        {photo.status === 'failed' && (
          <button type="button" className="button button-secondary" onClick={onRetry} aria-label={t('publish.retryPhoto', { name })}>
            {t('errors.retry')}
          </button>
        )}
        <button type="button" className="button button-secondary" onClick={onRemove} disabled={photo.status === 'uploading'} aria-label={t('publish.removePhoto', { name })}>
          {t('publish.remove')}
        </button>
      </span>
    </li>
  );
}
