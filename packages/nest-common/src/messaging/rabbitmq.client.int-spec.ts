import { randomUUID } from 'node:crypto';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { connect, type ChannelModel } from 'amqplib';
import { Registry } from 'prom-client';
import { afterAll, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import { InvalidMessageError, RABBITMQ_OPTIONS, RabbitMqClient, RabbitMqUnavailableError } from './rabbitmq.client.js';
import { RabbitMqModule } from './rabbitmq.module.js';

/** Client démarré comme dans une application (onApplicationBootstrap). */
const startClient = async (exchange: string, url = inject('testRabbitMqUrl'), registry?: Registry) => {
  const client = new RabbitMqClient({ url, exchange, retryDelayMs: 50 }, registry);
  return client;
};

describe('RabbitMqClient', () => {
  let observer: ChannelModel;

  beforeAll(async () => {
    observer = await connect(inject('testRabbitMqUrl'));
  });

  afterAll(async () => {
    await observer.close();
  });

  it('refuse de publier tant que la connexion n’est pas établie', async () => {
    const client = await startClient(`test.${randomUUID()}`);
    await expect(client.publish({ routingKey: 'a.b', messageId: randomUUID(), body: {} })).rejects.toBeInstanceOf(
      RabbitMqUnavailableError,
    );
  });

  it('publie un message persistant, confirmé par le broker, avec ses métadonnées', async () => {
    const exchange = `test.${randomUUID()}`;
    const registry = new Registry();
    const client = await startClient(exchange, undefined, registry);
    await client.onApplicationBootstrap();
    await vi.waitFor(() => expect(client.isConnected).toBe(true), { timeout: 10_000 });
    expect(await registry.metrics()).toContain('rabbitmq_connected 1');

    const channel = await observer.createChannel();
    const { queue } = await channel.assertQueue('', { exclusive: true });
    await channel.bindQueue(queue, exchange, 'article.*');

    const messageId = randomUUID();
    await client.publish({ routingKey: 'article.publie', messageId, body: { hello: 'monde' } });
    const message = await vi.waitFor(async () => {
      const got = await channel.get(queue, { noAck: true });
      expect(got).not.toBe(false);
      return got as Exclude<typeof got, false>;
    });
    expect(JSON.parse(message.content.toString())).toEqual({ hello: 'monde' });
    expect(message.properties).toMatchObject({ messageId, deliveryMode: 2, contentType: 'application/json' });

    await client.onApplicationShutdown();
    expect(client.isConnected).toBe(false);
    expect(await registry.metrics()).toContain('rabbitmq_connected 0');
    await channel.close();
  });

  describe('consommateur', () => {
    const exchange = `test.${randomUUID()}`;
    let client: RabbitMqClient;
    const handled: unknown[] = [];
    let failuresToSimulate = 0;

    beforeAll(async () => {
      client = await startClient(exchange);
      client.consume({
        queue: 'test-service.demo',
        routingKeys: ['demo.*'],
        handler: (body) => {
          if ((body as { invalid?: boolean }).invalid) {
            return Promise.reject(new InvalidMessageError('contrat non respecté'));
          }
          if (failuresToSimulate > 0) {
            failuresToSimulate -= 1;
            return Promise.reject(new Error('base indisponible'));
          }
          handled.push(body);
          return Promise.resolve();
        },
      });
      await client.onApplicationBootstrap();
      await vi.waitFor(() => expect(client.isConnected).toBe(true), { timeout: 10_000 });
    });

    afterAll(async () => {
      await client.onApplicationShutdown();
    });

    const deadLetterCount = async () => {
      const channel = await observer.createChannel();
      const { messageCount } = await channel.checkQueue(`${client.queueName('test-service.demo')}.dead-letter`);
      await channel.close();
      return messageCount;
    };

    it('crée une file durable préfixée par l’exchange et y consomme les messages', async () => {
      expect(client.queueName('test-service.demo')).toBe(`${exchange}.test-service.demo`);
      await client.publish({ routingKey: 'demo.ok', messageId: randomUUID(), body: { n: 1 } });
      await vi.waitFor(() => expect(handled).toContainEqual({ n: 1 }));
    });

    it('remet en file un message après une erreur passagère, puis le traite', async () => {
      failuresToSimulate = 2;
      await client.publish({ routingKey: 'demo.retry', messageId: randomUUID(), body: { n: 2 } });
      await vi.waitFor(() => expect(handled).toContainEqual({ n: 2 }), { timeout: 5000 });
      expect(failuresToSimulate).toBe(0);
    });

    it('envoie un message non conforme ou illisible dans la file des messages morts', async () => {
      await client.publish({ routingKey: 'demo.bad', messageId: randomUUID(), body: { invalid: true } });
      const channel = await observer.createConfirmChannel();
      channel.publish(exchange, 'demo.garbage', Buffer.from('{pas du json'));
      await channel.waitForConfirms();
      await channel.close();
      await vi.waitFor(async () => expect(await deadLetterCount()).toBe(2), { timeout: 5000 });
    });
  });

  it('reste déconnecté sans erreur quand le broker est injoignable', async () => {
    const client = await startClient(`test.${randomUUID()}`, 'amqp://127.0.0.1:1');
    await client.onApplicationBootstrap();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(client.isConnected).toBe(false);
    await client.onApplicationShutdown();
  });
});

describe('RabbitMqModule', () => {
  it('lit l’URL et l’exchange dans la configuration', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          ignoreEnvVars: true,
          load: [() => ({ RABBITMQ_URL: 'amqp://rabbitmq:5672', RABBITMQ_EXCHANGE: 'collector.events' })],
        }),
        RabbitMqModule.forRootFromConfig(),
      ],
    }).compile();
    expect(moduleRef.get(RABBITMQ_OPTIONS)).toEqual({ url: 'amqp://rabbitmq:5672', exchange: 'collector.events' });
    expect(moduleRef.get(RabbitMqClient)).toBeInstanceOf(RabbitMqClient);
  });

  it('accepte des options explicites', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [RabbitMqModule.forRoot({ url: 'amqp://localhost', exchange: 'x' })],
    }).compile();
    expect(moduleRef.get(RABBITMQ_OPTIONS)).toEqual({ url: 'amqp://localhost', exchange: 'x' });
  });
});
