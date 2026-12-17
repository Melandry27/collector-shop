import type { CollectorEvent } from '@collector/contracts';
import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * Événement à publier sur RabbitMQ (pattern transactional outbox, US-03).
 * Il est écrit dans la même transaction que l'article : si RabbitMQ est indisponible, l'événement
 * n'est pas perdu, il attend en base. Le relais (S3-04) le publie puis renseigne `publishedAt`.
 */
@Entity({ name: 'outbox_event' })
@Index('IDX_outbox_event_pending', ['createdAt'], { where: '"published_at" IS NULL' })
export class OutboxEvent {
  /** Identique à `eventId` de l'enveloppe : clé d'idempotence côté consommateur. */
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'PK_outbox_event' })
  id!: string;

  @Column({ name: 'routing_key', type: 'varchar', length: 100 })
  routingKey!: string;

  /** Enveloppe complète de l'événement (contrats de @collector/contracts). */
  @Column({ type: 'jsonb' })
  payload!: CollectorEvent;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  publishedAt!: Date | null;

  /** Tentatives de publication, pour le suivi et l'alerte (S3-04). */
  @Column({ type: 'integer', default: 0 })
  attempts!: number;
}
