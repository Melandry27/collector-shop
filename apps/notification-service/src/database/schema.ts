import { ProcessedEvent } from '../events/processed-event.entity.js';
import { Interest } from '../interests/interest.entity.js';
import { Notification } from '../notifications/notification.entity.js';
import { NotificationSchema1766200000000 } from './migrations/1766200000000-notification-schema.js';

/** Schéma de notification-service : entités et migrations, dans l'ordre d'application. */
export const NOTIFICATION_SCHEMA = {
  entities: [Interest, Notification, ProcessedEvent],
  migrations: [NotificationSchema1766200000000],
};
