import { useTranslation } from 'react-i18next';
import type { ReviewStatus } from '../api/types';

const icons: Record<ReviewStatus, string> = {
  PUBLISHED: 'M4 10.5l4 4 8-9',
  REFUSED: 'M5 5l10 10M15 5L5 15',
  MANUAL_REVIEW: 'M10 4.5V10l3.5 2',
};

export function StatusBadge({ status }: { status: ReviewStatus }) {
  const { t } = useTranslation();
  return (
    <span className={`badge badge-${status.toLowerCase()}`}>
      <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={icons[status]} />
      </svg>
      {t(`status.${status}`, { defaultValue: status })}
    </span>
  );
}

export function Reasons({ codes }: { codes: string[] }) {
  const { t } = useTranslation();
  if (codes.length === 0) return null;
  return (
    <ul className="reasons">
      {codes.map((code) => (
        <li key={code}>{t(`reasons.${code}`, { defaultValue: code })}</li>
      ))}
    </ul>
  );
}
