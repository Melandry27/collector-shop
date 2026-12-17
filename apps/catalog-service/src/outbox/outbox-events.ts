import { randomUUID } from 'node:crypto';
import { RoutingKeys, type ArticlePublieEvent, type ArticleRefuseEvent } from '@collector/contracts';
import type { EntityManager } from 'typeorm';
import type { Article } from '../articles/article.entity.js';
import { OutboxEvent } from './outbox-event.entity.js';

export function articlePublieEvent(article: Article, occurredAt: Date): ArticlePublieEvent {
  return {
    eventId: randomUUID(),
    type: RoutingKeys.ArticlePublie,
    version: 1,
    occurredAt: occurredAt.toISOString(),
    payload: {
      articleId: article.id,
      shopId: article.shopId,
      sellerId: article.sellerId,
      categoryId: article.categoryId,
      title: article.title,
      priceCents: article.priceCents,
      currency: article.currency,
    },
  };
}

export function articleRefuseEvent(article: Article, occurredAt: Date): ArticleRefuseEvent {
  return {
    eventId: randomUUID(),
    type: RoutingKeys.ArticleRefuse,
    version: 1,
    occurredAt: occurredAt.toISOString(),
    payload: { articleId: article.id, sellerId: article.sellerId, reasons: [...article.reasons] },
  };
}

/** Ajoute l'événement à l'outbox, dans la transaction de l'appelant. */
export async function enqueueEvent(
  manager: EntityManager,
  event: ArticlePublieEvent | ArticleRefuseEvent,
): Promise<void> {
  await manager.insert(OutboxEvent, { id: event.eventId, routingKey: event.type, payload: event, publishedAt: null });
}
