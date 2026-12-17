import { useState } from 'react';
import { useTranslation } from 'react-i18next';

/** Photo d'article en cadre 4:3, avec repli lisible si l'URL manque ou ne charge pas. */
export function Photo({ src, alt, eager = false }: { src?: string; alt: string; eager?: boolean }) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || failed === src) {
    return <span className="photo photo-missing">{t('photo.unavailable')}</span>;
  }
  return (
    <img
      className="photo"
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      onError={() => setFailed(src)}
    />
  );
}
