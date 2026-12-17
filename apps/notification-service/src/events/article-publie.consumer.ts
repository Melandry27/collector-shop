import { RoutingKeys, type ArticlePublieEvent } from '@collector/contracts';
import { InvalidMessageError, METRICS_REGISTRY, RabbitMqClient } from '@collector/nest-common';
import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Counter, type Registry } from 'prom-client';
import type { DataSource } from 'typeorm';
import { parseArticlePublie } from './article-publie.parser.js';

/** File du consommateur ; nom réel sur EKS : `collector.events.notification-service.article.publie`. */
export const ARTICLE_PUBLIE_QUEUE = 'notification-service.article.publie';

export interface ProcessingResult {
  duplicate: boolean;
  notified: number;
}

/**
 * Consommateur de `article.publie` (US-04) : notifie les acheteurs dont un centre d'intérêt
 * correspond à la catégorie de l'article, sauf le vendeur lui-même.
 * Idempotent : un même eventId reçu deux fois ne crée aucune notification de plus.
 */
@Injectable()
export class ArticlePublieConsumer implements OnModuleInit {
  private readonly logger = new Logger(ArticlePublieConsumer.name);
  private readonly events: Counter<'result'>;
  private readonly notifications: Counter;

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly rabbitMq: RabbitMqClient,
    @Inject(METRICS_REGISTRY) registry: Registry,
  ) {
    this.events = new Counter({
      name: 'notification_events_total',
      help: 'Événements article.publie reçus, par résultat (processed, duplicate, invalid)',
      labelNames: ['result'],
      registers: [registry],
    });
    this.notifications = new Counter({
      name: 'notification_created_total',
      help: 'Notifications créées pour les acheteurs',
      registers: [registry],
    });
  }

  onModuleInit(): void {
    this.rabbitMq.consume({
      queue: ARTICLE_PUBLIE_QUEUE,
      routingKeys: [RoutingKeys.ArticlePublie],
      handler: (body) => this.handle(body).then(() => undefined),
    });
  }

  async handle(body: unknown): Promise<ProcessingResult> {
    let event: ArticlePublieEvent;
    try {
      event = parseArticlePublie(body);
    } catch (error) {
      if (error instanceof InvalidMessageError) {
        this.events.inc({ result: 'invalid' });
      }
      throw error;
    }

    const result = await this.dataSource.transaction(async (manager) => {
      const claimed: unknown[] = await manager.query(
        `INSERT INTO processed_event (event_id, type) VALUES ($1, $2)
         ON CONFLICT (event_id) DO NOTHING RETURNING event_id`,
        [event.eventId, event.type],
      );
      if (claimed.length === 0) {
        return { duplicate: true, notified: 0 };
      }
      // Une seule requête quel que soit le nombre d'acheteurs intéressés.
      const created: unknown[] = await manager.query(
        `INSERT INTO notification (user_id, article_id, category_id, title, price_cents)
         SELECT user_id, $1::uuid, $2::varchar, $3::varchar, $4::integer
           FROM interest WHERE category_id = $2::varchar AND user_id <> $5::varchar
         ON CONFLICT (user_id, article_id) DO NOTHING RETURNING id`,
        [event.payload.articleId, event.payload.categoryId, event.payload.title, event.payload.priceCents, event.payload.sellerId],
      );
      return { duplicate: false, notified: created.length };
    });

    this.events.inc({ result: result.duplicate ? 'duplicate' : 'processed' });
    this.notifications.inc(result.notified);
    this.logger.log(
      result.duplicate
        ? `Événement ${event.eventId} déjà traité : ignoré`
        : `Article ${event.payload.articleId} : ${result.notified} acheteur(s) notifié(s)`,
    );
    return result;
  }
}
