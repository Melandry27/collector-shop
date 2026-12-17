import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** Boutique d'un vendeur (un vendeur peut en avoir plusieurs). */
@Entity({ name: 'shop' })
export class Shop {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_shop' })
  id!: string;

  /** Identifiant Keycloak du vendeur (claim `sub`). */
  @Index('IDX_shop_seller')
  @Column({ name: 'seller_id', type: 'varchar', length: 64 })
  sellerId!: string;

  @Column({ type: 'varchar', length: 80 })
  name!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
