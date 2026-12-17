import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

/**
 * Événements déjà traités : RabbitMQ livre au moins une fois, un même `eventId` peut donc arriver
 * deux fois (relais de l'outbox relancé, message remis en file). Son insertion, dans la transaction
 * du traitement, garantit qu'il n'est appliqué qu'une fois.
 */
@Entity({ name: 'processed_event' })
export class ProcessedEvent {
  @PrimaryColumn({ name: 'event_id', type: 'uuid', primaryKeyConstraintName: 'PK_processed_event' })
  eventId!: string;

  @Column({ type: 'varchar', length: 100 })
  type!: string;

  @CreateDateColumn({ name: 'processed_at', type: 'timestamptz' })
  processedAt!: Date;
}
