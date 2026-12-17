import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import { Category } from '../categories/category.entity.js';
import { Shop } from '../shops/shop.entity.js';
import type { ArticleStatus, ControlReason } from './article-status.js';
import { ArticlePhoto } from './article-photo.entity.js';

/** Article mis en vente. Montants en centimes d'euro (pas de flottants pour l'argent). */
@Entity({ name: 'article' })
@Index('IDX_article_category_status', ['categoryId', 'status'])
@Index('IDX_article_status_published', ['status', 'publishedAt'])
@Check('CHK_article_status', `status IN ('PENDING_REVIEW', 'PUBLISHED', 'REFUSED', 'MANUAL_REVIEW')`)
@Check('CHK_article_shipping', 'shipping_cents >= 0')
export class Article {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_article' })
  id!: string;

  @Column({ name: 'shop_id', type: 'uuid' })
  shopId!: string;

  @ManyToOne(() => Shop, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'shop_id', foreignKeyConstraintName: 'FK_article_shop' })
  shop?: Relation<Shop>;

  /** Identifiant Keycloak du vendeur, dupliqué pour filtrer « mes articles » sans jointure. */
  @Index('IDX_article_seller')
  @Column({ name: 'seller_id', type: 'varchar', length: 64 })
  sellerId!: string;

  @Column({ name: 'category_id', type: 'varchar', length: 40 })
  categoryId!: string;

  @ManyToOne(() => Category, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'category_id', foreignKeyConstraintName: 'FK_article_category' })
  category?: Relation<Category>;

  @Column({ type: 'varchar', length: 120 })
  title!: string;

  @Column({ type: 'text' })
  description!: string;

  @Column({ name: 'price_cents', type: 'integer' })
  priceCents!: number;

  @Column({ name: 'shipping_cents', type: 'integer' })
  shippingCents!: number;

  @Column({ type: 'char', length: 3, default: 'EUR' })
  currency!: 'EUR';

  @Column({ type: 'varchar', length: 20 })
  status!: ArticleStatus;

  /** Motifs du dernier contrôle automatique (vide si publié ou en attente). */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  reasons!: ControlReason[];

  @OneToMany(() => ArticlePhoto, (photo) => photo.article, { cascade: ['insert'] })
  photos?: Relation<ArticlePhoto>[];

  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  publishedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
