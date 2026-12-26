import type { TFunction } from 'i18next';
import type { Category } from './api/types';

/** Nom traduit d'une catégorie, d'après son identifiant ; à défaut, le nom renvoyé par l'API. */
export const categoryLabel = (t: TFunction, category: Category): string =>
  t(`categories.${category.id}`, { defaultValue: category.name });
