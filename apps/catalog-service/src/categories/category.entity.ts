import { Column, Entity, PrimaryColumn } from 'typeorm';

/** Catégorie d'objets de collection ; sert aussi de centre d'intérêt (US-06). */
@Entity({ name: 'category' })
export class Category {
  /** Identifiant lisible (slug), par exemple `cartes`. */
  @PrimaryColumn({ type: 'varchar', length: 40, primaryKeyConstraintName: 'PK_category' })
  id!: string;

  @Column({ type: 'varchar', length: 80 })
  name!: string;
}
