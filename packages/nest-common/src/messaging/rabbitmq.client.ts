import { setTimeout as delay } from 'node:timers/promises';
import { Inject, Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown, Optional } from '@nestjs/common';
import { connect, type ChannelModel, type ConfirmChannel, type ConsumeMessage, type RecoveringChannelModel } from 'amqplib';
import { Gauge, type Registry } from 'prom-client';
import { METRICS_REGISTRY } from '../metrics.constants.js';

export const RABBITMQ_OPTIONS = Symbol('RABBITMQ_OPTIONS');

export interface RabbitMqOptions {
  url: string;
  /** Exchange topic des événements métier, déclaré durable à chaque connexion. */
  exchange: string;
  /** Délai avant de remettre en file un message dont le traitement a échoué (erreur passagère). */
  retryDelayMs?: number;
}

/** Message publié : corps JSON et métadonnées AMQP. */
export interface OutgoingMessage {
  routingKey: string;
  /** Identifiant unique, repris dans la propriété AMQP `message-id` (idempotence côté consommateur). */
  messageId: string;
  body: unknown;
}

/** RabbitMQ n'est pas joignable : le message n'a pas été publié et doit être retenté. */
export class RabbitMqUnavailableError extends Error {
  constructor() {
    super('RabbitMQ indisponible');
    this.name = 'RabbitMqUnavailableError';
  }
}

/** Message illisible ou non conforme au contrat : il part dans la file des messages morts, sans nouvel essai. */
export class InvalidMessageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidMessageError';
  }
}

export interface ConsumerOptions {
  /**
   * Nom de la file durable propre au service consommateur, par exemple `notification-service.article.publie`.
   * La file réelle est préfixée par l'exchange (voir RabbitMqClient.queueName).
   */
  queue: string;
  routingKeys: string[];
  /** Messages non acquittés simultanément par réplica. */
  prefetch?: number;
  handler: (body: unknown, message: ConsumeMessage) => Promise<void>;
}

/**
 * Connexion RabbitMQ avec reconnexion automatique (option `recovery` d'amqplib) et confirmations de publication.
 * - Le service démarre même si RabbitMQ est absent : les publications échouent alors avec
 *   RabbitMqUnavailableError (l'outbox les retentera) et les consommateurs reprennent à la reconnexion.
 * - L'état de la connexion est exposé sur /metrics (`rabbitmq_connected`), pour l'alerte Grafana.
 *   Il ne fait pas partie de la readiness : une panne de RabbitMQ ne doit pas retirer le service du trafic.
 */
@Injectable()
export class RabbitMqClient implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(RabbitMqClient.name);
  private readonly consumers: ConsumerOptions[] = [];
  private readonly connectedGauge?: Gauge;
  private connection?: RecoveringChannelModel;
  private channel?: ConfirmChannel;
  private stopping = false;

  constructor(
    @Inject(RABBITMQ_OPTIONS) private readonly options: RabbitMqOptions,
    @Optional() @Inject(METRICS_REGISTRY) registry?: Registry,
  ) {
    if (registry) {
      this.connectedGauge = new Gauge({
        name: 'rabbitmq_connected',
        help: 'Connexion à RabbitMQ établie (1) ou perdue (0)',
        registers: [registry],
      });
      this.connectedGauge.set(0);
    }
  }

  get isConnected(): boolean {
    return this.channel !== undefined;
  }

  /** Nom réel d'une file : préfixé par l'exchange, auquel elle est liée (isolement des environnements et des tests). */
  queueName(queue: string): string {
    return `${this.options.exchange}.${queue}`;
  }

  /** Déclare un consommateur ; sa file et ses liaisons sont (re)créées à chaque connexion. À appeler dans onModuleInit. */
  consume(consumer: ConsumerOptions): void {
    this.consumers.push(consumer);
  }

  /** Publie un message persistant et attend la confirmation du broker (publisher confirms). */
  async publish(message: OutgoingMessage): Promise<void> {
    const channel = this.channel;
    if (!channel) {
      throw new RabbitMqUnavailableError();
    }
    await new Promise<void>((resolve, reject) => {
      channel.publish(
        this.options.exchange,
        message.routingKey,
        Buffer.from(JSON.stringify(message.body)),
        {
          persistent: true,
          contentType: 'application/json',
          messageId: message.messageId,
          type: message.routingKey,
          timestamp: Math.floor(Date.now() / 1000),
        },
        (error: unknown) => (error ? reject(error instanceof Error ? error : new Error(String(error))) : resolve()),
      );
    });
  }

  /** Connexion après l'initialisation des modules, pour que les consommateurs soient déjà déclarés. */
  async onApplicationBootstrap(): Promise<void> {
    const connection = await connect(this.options.url, {
      recovery: {
        waitForConnect: false,
        initialDelay: 500,
        maxDelay: 10_000,
        maxRetries: Infinity,
        setup: (model: ChannelModel) => this.setup(model),
      },
    });
    connection.on('error', (error: Error) => this.logger.warn(`Erreur de connexion RabbitMQ : ${error.message}`));
    connection.on('disconnect', () => this.markDisconnected());
    connection.on('reconnect-scheduled', ({ attempt, delay: wait }: { attempt: number; delay: number }) =>
      this.logger.warn(`RabbitMQ injoignable, nouvelle tentative ${attempt} dans ${wait} ms`),
    );
    this.connection = connection;
  }

  async onApplicationShutdown(): Promise<void> {
    this.stopping = true;
    this.markDisconnected();
    await this.connection?.close().catch(() => undefined);
  }

  private async setup(model: ChannelModel): Promise<void> {
    const channel = await model.createConfirmChannel();
    channel.on('error', (error: Error) => this.logger.warn(`Erreur de canal RabbitMQ : ${error.message}`));
    channel.on('close', () => {
      if (this.channel === channel) {
        this.markDisconnected();
      }
    });
    await channel.assertExchange(this.options.exchange, 'topic', { durable: true });
    for (const consumer of this.consumers) {
      await this.startConsumer(channel, consumer);
    }
    this.channel = channel;
    this.connectedGauge?.set(1);
    this.logger.log(`Connecté à RabbitMQ (exchange ${this.options.exchange})`);
  }

  private async startConsumer(channel: ConfirmChannel, consumer: ConsumerOptions): Promise<void> {
    // Messages illisibles : file des messages morts propre au consommateur, pour analyse.
    const queue = this.queueName(consumer.queue);
    const deadLetterExchange = `${this.options.exchange}.dead-letter`;
    await channel.assertExchange(deadLetterExchange, 'topic', { durable: true });
    await channel.assertQueue(`${queue}.dead-letter`, { durable: true });
    await channel.bindQueue(`${queue}.dead-letter`, deadLetterExchange, '#');

    await channel.assertQueue(queue, { durable: true, deadLetterExchange });
    for (const routingKey of consumer.routingKeys) {
      await channel.bindQueue(queue, this.options.exchange, routingKey);
    }
    await channel.prefetch(consumer.prefetch ?? 10);
    await channel.consume(queue, (message) => {
      if (message) {
        void this.handle(channel, consumer, message);
      }
    });
  }

  /** Acquittement après traitement : livraison au moins une fois, le consommateur doit être idempotent. */
  private async handle(channel: ConfirmChannel, consumer: ConsumerOptions, message: ConsumeMessage): Promise<void> {
    try {
      let body: unknown;
      try {
        body = JSON.parse(message.content.toString('utf8'));
      } catch {
        throw new InvalidMessageError('Corps JSON illisible');
      }
      await consumer.handler(body, message);
      channel.ack(message);
    } catch (error) {
      if (error instanceof InvalidMessageError) {
        this.logger.warn(`Message rejeté vers ${this.queueName(consumer.queue)}.dead-letter : ${error.message}`);
        channel.nack(message, false, false);
        return;
      }
      // Erreur passagère (base indisponible…) : remise en file après un délai, pour éviter une boucle serrée.
      this.logger.error(`Traitement en échec, message remis en file : ${(error as Error).message}`);
      await delay(this.options.retryDelayMs ?? 1000);
      if (!this.stopping) {
        channel.nack(message, false, true);
      }
    }
  }

  private markDisconnected(): void {
    this.channel = undefined;
    this.connectedGauge?.set(0);
  }
}
