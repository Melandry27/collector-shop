import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Article } from './article.entity.js';

/** Historique des prix d'un article (exigence EF-07 : variations historisées). */
@Entity({ name: 'price_history' })
export class PriceHistory {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_price_history' })
  id!: string;

  @Index('IDX_price_history_article')
  @Column({ name: 'article_id', type: 'uuid' })
  articleId!: string;

  @ManyToOne(() => Article, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'article_id', foreignKeyConstraintName: 'FK_price_history_article' })
  article?: Article;

  @Column({ name: 'price_cents', type: 'integer' })
  priceCents!: number;

  @CreateDateColumn({ name: 'recorded_at', type: 'timestamptz' })
  recordedAt!: Date;
}
