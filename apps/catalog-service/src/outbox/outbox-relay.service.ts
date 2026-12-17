import { METRICS_REGISTRY, RabbitMqClient } from '@collector/nest-common';
import { Inject, Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { Counter, Gauge, type Registry } from 'prom-client';
import { DataSource, IsNull } from 'typeorm';
import type { EnvironmentVariables } from '../config/environment.js';
import { OutboxEvent } from './outbox-event.entity.js';

const BATCH_SIZE = 50;

/**
 * Relais de l'outbox vers RabbitMQ (pattern transactional outbox, US-03).
 * À intervalle régulier, publie les événements en attente dans l'ordre de création, puis les marque publiés.
 * - `FOR UPDATE SKIP LOCKED` : plusieurs réplicas peuvent relever l'outbox sans publier deux fois le même lot.
 * - Livraison au moins une fois : un événement publié mais non marqué (arrêt brutal) le sera de nouveau ;
 *   le consommateur dédoublonne par `eventId`.
 * - RabbitMQ indisponible : les événements restent en base et partent dès la reconnexion.
 */
@Injectable()
export class OutboxRelay implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(OutboxRelay.name);
  private readonly intervalMs: number;
  private readonly published: Counter;
  private readonly pending: Gauge;
  private timer?: NodeJS.Timeout;
  private running?: Promise<number>;

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly rabbitMq: RabbitMqClient,
    config: ConfigService<EnvironmentVariables, true>,
    @Inject(METRICS_REGISTRY) registry: Registry,
  ) {
    this.intervalMs = config.get('OUTBOX_POLL_INTERVAL_MS', { infer: true });
    this.published = new Counter({
      name: 'catalog_outbox_published_total',
      help: 'Événements de l’outbox publiés sur RabbitMQ',
      registers: [registry],
    });
    this.pending = new Gauge({
      name: 'catalog_outbox_pending_events',
      help: 'Événements de l’outbox en attente de publication (croît si RabbitMQ est indisponible)',
      registers: [registry],
    });
  }

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => void this.relayOnce(), this.intervalMs);
  }

  async onApplicationShutdown(): Promise<void> {
    clearInterval(this.timer);
    await this.running;
  }

  /** Une relève : renvoie le nombre d'événements publiés. Sans effet si une relève est déjà en cours. */
  relayOnce(): Promise<number> {
    if (!this.running) {
      this.running = this.relayBatch()
        .catch((error: unknown) => {
          this.logger.error(`Relève de l'outbox en échec : ${(error as Error).message}`);
          return 0;
        })
        .finally(() => {
          this.running = undefined;
        });
    }
    return this.running;
  }

  private async relayBatch(): Promise<number> {
    const published = this.rabbitMq.isConnected ? await this.publishBatch() : 0;
    // Mesuré à chaque relève (index partiel sur les événements en attente : requête peu coûteuse).
    this.pending.set(await this.dataSource.getRepository(OutboxEvent).countBy({ publishedAt: IsNull() }));
    return published;
  }

  private publishBatch(): Promise<number> {
    return this.dataSource.transaction(async (manager) => {
      const events = await manager
        .createQueryBuilder(OutboxEvent, 'event')
        .where('event.publishedAt IS NULL')
        .orderBy('event.createdAt', 'ASC')
        .limit(BATCH_SIZE)
        .setLock('pessimistic_write')
        .setOnLocked('skip_locked')
        .getMany();

      let count = 0;
      for (const event of events) {
        try {
          await this.rabbitMq.publish({ routingKey: event.routingKey, messageId: event.id, body: event.payload });
        } catch (error) {
          // Arrêt du lot pour garder l'ordre ; l'événement sera retenté à la prochaine relève.
          await manager.increment(OutboxEvent, { id: event.id }, 'attempts', 1);
          this.logger.warn(`Publication de ${event.routingKey} (${event.id}) en échec : ${(error as Error).message}`);
          break;
        }
        await manager.update(OutboxEvent, { id: event.id }, { publishedAt: new Date() });
        count += 1;
      }
      this.published.inc(count);
      return count;
    });
  }
}
