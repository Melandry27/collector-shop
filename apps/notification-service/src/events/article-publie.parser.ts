import { InvalidMessageError } from '@collector/nest-common';
import { RoutingKeys, type ArticlePublieEvent } from '@collector/contracts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isText = (value: unknown, maxLength: number): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= maxLength;

/**
 * Vérifie qu'un message reçu respecte le contrat `article.publie` v1 (@collector/contracts).
 * Un message non conforme lève InvalidMessageError : il part dans la file des messages morts.
 */
export function parseArticlePublie(body: unknown): ArticlePublieEvent {
  if (!isRecord(body) || !isRecord(body.payload)) {
    throw new InvalidMessageError('Enveloppe d’événement absente');
  }
  if (body.type !== RoutingKeys.ArticlePublie || body.version !== 1) {
    throw new InvalidMessageError(`Type ou version non pris en charge : ${String(body.type)} v${String(body.version)}`);
  }
  const { payload } = body;
  const valid =
    typeof body.eventId === 'string' &&
    UUID.test(body.eventId) &&
    typeof body.occurredAt === 'string' &&
    !Number.isNaN(Date.parse(body.occurredAt)) &&
    typeof payload.articleId === 'string' &&
    UUID.test(payload.articleId) &&
    isText(payload.shopId, 64) &&
    isText(payload.sellerId, 64) &&
    isText(payload.categoryId, 40) &&
    isText(payload.title, 120) &&
    Number.isInteger(payload.priceCents) &&
    payload.currency === 'EUR';
  if (!valid) {
    throw new InvalidMessageError('Champs de l’événement article.publie invalides');
  }
  return body as unknown as ArticlePublieEvent;
}
