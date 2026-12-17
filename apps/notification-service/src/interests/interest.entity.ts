import { CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';

/** Centre d'intérêt d'un acheteur : une catégorie du catalogue (US-06). */
@Entity({ name: 'interest' })
@Index('IDX_interest_category', ['categoryId'])
export class Interest {
  /** Identifiant Keycloak de l'acheteur (claim `sub`). */
  @PrimaryColumn({ name: 'user_id', type: 'varchar', length: 64, primaryKeyConstraintName: 'PK_interest' })
  userId!: string;

  @PrimaryColumn({ name: 'category_id', type: 'varchar', length: 40, primaryKeyConstraintName: 'PK_interest' })
  categoryId!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
