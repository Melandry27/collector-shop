import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** Notification in-app d'un acheteur : un article publié dans une catégorie qui l'intéresse. */
@Entity({ name: 'notification' })
@Index('UQ_notification_user_article', ['userId', 'articleId'], { unique: true })
@Index('IDX_notification_user_created', ['userId', 'createdAt'])
export class Notification {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_notification' })
  id!: string;

  @Column({ name: 'user_id', type: 'varchar', length: 64 })
  userId!: string;

  @Column({ name: 'article_id', type: 'uuid' })
  articleId!: string;

  @Column({ name: 'category_id', type: 'varchar', length: 40 })
  categoryId!: string;

  /** Copie du titre et du prix au moment de la publication : la notification reste lisible seule. */
  @Column({ type: 'varchar', length: 120 })
  title!: string;

  @Column({ name: 'price_cents', type: 'integer' })
  priceCents!: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @Column({ name: 'read_at', type: 'timestamptz', nullable: true })
  readAt!: Date | null;
}
