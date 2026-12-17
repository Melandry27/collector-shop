import { ArticlePhoto } from '../articles/article-photo.entity.js';
import { Article } from '../articles/article.entity.js';
import { PriceHistory } from '../articles/price-history.entity.js';
import { Category } from '../categories/category.entity.js';
import { OutboxEvent } from '../outbox/outbox-event.entity.js';
import { Shop } from '../shops/shop.entity.js';
import { InitialSchema1766000000000 } from './migrations/1766000000000-initial-schema.js';
import { Outbox1766100000000 } from './migrations/1766100000000-outbox.js';

/** Schéma du catalogue : entités et migrations, dans l'ordre d'application. */
export const CATALOG_SCHEMA = {
  entities: [Category, Shop, Article, ArticlePhoto, PriceHistory, OutboxEvent],
  migrations: [InitialSchema1766000000000, Outbox1766100000000],
};
