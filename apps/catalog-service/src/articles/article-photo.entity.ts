import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, type Relation } from 'typeorm';
import { Article } from './article.entity.js';

/** Photo d'un article : référence d'un objet du bucket S3 privé (ADR-0005). */
@Entity({ name: 'article_photo' })
@Check('CHK_article_photo_position', 'position BETWEEN 0 AND 4')
export class ArticlePhoto {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_article_photo' })
  id!: string;

  @Index('IDX_article_photo_article')
  @Column({ name: 'article_id', type: 'uuid' })
  articleId!: string;

  @ManyToOne(() => Article, (article) => article.photos, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'article_id', foreignKeyConstraintName: 'FK_article_photo_article' })
  article?: Relation<Article>;

  /** Clé de l'objet dans le bucket, générée par le serveur : photos/<vendeur>/<uuid>.<ext>. */
  @Index('UQ_article_photo_object_key', { unique: true })
  @Column({ name: 'object_key', type: 'varchar', length: 255 })
  objectKey!: string;

  /** Ordre d'affichage (0 = photo principale). */
  @Column({ type: 'smallint' })
  position!: number;
}
