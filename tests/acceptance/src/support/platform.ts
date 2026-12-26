import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer, type AddressInfo } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { CreateBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { connect, type Channel, type ChannelModel } from 'amqplib';
import { generateKeyPair, importJWK, SignJWT } from 'jose';
import pg from 'pg';
import request from 'supertest';
import { expect, inject, vi } from 'vitest';

const REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));

export type Role = 'buyer' | 'seller' | 'admin';

/** Utilisateur connecté : son jeton est signé par la clé de l'émetteur de test, au format de Keycloak. */
export interface User {
  id: string;
  token: string;
}

export interface ReceivedEvent {
  routingKey: string;
  body: { eventId: string; type: string; payload: Record<string, unknown> };
}

interface SubmitOverrides {
  title?: string;
  description?: string;
  categoryId?: string;
  priceCents?: number;
  shippingCents?: number;
  photoKeys?: string[];
}

/** JPEG minimal : S3 ne lit pas le contenu, seuls le type et la taille déclarés sont vérifiés. */
export const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(2048)]);

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

/** Démarre un service compilé (npm run build), tel qu'il s'exécute dans son image, et attend qu'il soit prêt. */
async function startService(name: string, env: Record<string, string>): Promise<{ url: string; process: ChildProcess }> {
  const port = await freePort();
  const child = spawn(process.execPath, [`apps/${name}/dist/main.js`], {
    cwd: REPOSITORY,
    env: { PATH: process.env.PATH, NODE_ENV: 'production', PORT: String(port), ...env },
  });
  let output = '';
  child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
  child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));

  const url = `http://127.0.0.1:${port}`;
  for (let attempt = 0; attempt < 150; attempt++) {
    if (child.exitCode !== null) break;
    const response = await fetch(`${url}/health`).catch(() => undefined);
    if (response?.ok) return { url, process: child };
    await delay(200);
  }
  child.kill();
  throw new Error(`${name} n'a pas démarré (npm run build a-t-il été lancé ?)\n${output.slice(-3000)}`);
}

/**
 * La plateforme vue de l'extérieur : catalog-service et notification-service dans deux processus, reliés
 * seulement par RabbitMQ. Bases et exchange neufs pour chaque fichier de test.
 */
export class Platform {
  private constructor(
    private readonly catalogUrl: string,
    private readonly notificationsUrl: string,
    private readonly exchange: string,
    private readonly broker: ChannelModel,
    private readonly channel: Channel,
    readonly events: ReceivedEvent[],
    private readonly cleanup: () => Promise<void>,
  ) {}

  static async start(): Promise<Platform> {
    const { database, rabbitMqUrl, s3, issuer } = inject('dependencies');
    const suffix = randomBytes(5).toString('hex');
    const exchange = `collector.events.acceptance.${suffix}`;
    const databases = [`catalog_${suffix}`, `notification_${suffix}`] as const;
    const bucket = `photos-${suffix}`;

    const admin = new pg.Client({ ...database, database: 'postgres' });
    await admin.connect();
    for (const name of databases) await admin.query(`CREATE DATABASE ${name}`);
    const storage = new S3Client({
      region: 'us-east-1',
      endpoint: s3.endpoint,
      forcePathStyle: true,
      credentials: { accessKeyId: s3.accessKey, secretAccessKey: s3.secretKey },
    });
    await storage.send(new CreateBucketCommand({ Bucket: bucket }));
    storage.destroy();

    // File témoin, déclarée avant les services : elle reçoit tous les événements publiés sur l'exchange.
    const broker = await connect(rabbitMqUrl);
    const channel = await broker.createChannel();
    await channel.assertExchange(exchange, 'topic', { durable: true });
    const { queue } = await channel.assertQueue('', { exclusive: true });
    await channel.bindQueue(queue, exchange, '#');
    const events: ReceivedEvent[] = [];
    await channel.consume(
      queue,
      (message) =>
        message &&
        events.push({ routingKey: message.fields.routingKey, body: JSON.parse(message.content.toString()) }),
      { noAck: true },
    );

    const common = {
      DB_HOST: database.host,
      DB_PORT: String(database.port),
      DB_USER: database.user,
      DB_PASSWORD: database.password,
      RABBITMQ_URL: rabbitMqUrl,
      RABBITMQ_EXCHANGE: exchange,
      OIDC_ISSUER: issuer,
    };
    const [catalog, notifications] = await Promise.all([
      startService('catalog-service', {
        ...common,
        DB_NAME: databases[0],
        OUTBOX_POLL_INTERVAL_MS: '100',
        S3_ENDPOINT: s3.endpoint,
        S3_ACCESS_KEY: s3.accessKey,
        S3_SECRET_KEY: s3.secretKey,
        S3_BUCKET_PHOTOS: bucket,
      }),
      startService('notification-service', { ...common, DB_NAME: databases[1] }),
    ]);

    return new Platform(catalog.url, notifications.url, exchange, broker, channel, events, async () => {
      await Promise.all(
        [catalog, notifications].map(({ process: child }) => {
          const exited = new Promise((resolve) => child.once('exit', resolve));
          child.kill('SIGTERM');
          return exited;
        }),
      );
      for (const name of databases) await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      await admin.end();
    });
  }

  async stop(): Promise<void> {
    await this.broker.close();
    await this.cleanup();
  }

  // --- Utilisateurs ---

  async user(role: Role, options: { expiresIn?: string; forged?: boolean } = {}): Promise<User> {
    const { issuer, signingKey } = inject('dependencies');
    const key = options.forged ? (await generateKeyPair('RS256')).privateKey : await importJWK(signingKey, 'RS256');
    const id = randomUUID();
    const token = await new SignJWT({ preferred_username: `test-${role}`, realm_access: { roles: [role] } })
      .setProtectedHeader({ alg: 'RS256', kid: 'acceptance' })
      .setSubject(id)
      .setIssuer(issuer)
      .setIssuedAt()
      .setExpirationTime(options.expiresIn ?? '10m')
      .sign(key);
    return { id, token };
  }

  // --- Appels HTTP ---

  /** Appel d'une route publique (/api/catalog/… ou /api/notifications/…), avec ou sans utilisateur. */
  call(method: 'get' | 'post' | 'put', path: string, user?: User): request.Test {
    const base = path.startsWith('/api/notifications') ? this.notificationsUrl : this.catalogUrl;
    const test = request(base)[method](path);
    return user ? test.auth(user.token, { type: 'bearer' }) : test;
  }

  async requestUploadUrl(seller: User, contentType = 'image/jpeg', sizeBytes = JPEG.length) {
    return this.call('post', '/api/catalog/photos/upload-urls', seller).send({ contentType, sizeBytes });
  }

  /** Envoie une photo comme le fait le navigateur et renvoie sa référence. */
  async uploadPhoto(seller: User): Promise<string> {
    const { body } = await this.requestUploadUrl(seller);
    const upload = await fetch(body.uploadUrl, { method: 'PUT', headers: body.headers, body: JPEG });
    expect(upload.status).toBe(200);
    return body.photoKey;
  }

  /** Corps d'un article conforme, avec une photo réellement envoyée sauf si photoKeys est donné. */
  async article(seller: User, overrides: SubmitOverrides = {}) {
    return {
      title: 'Carte illustrée, série 1998',
      description: 'Très bon état, conservée sous pochette.',
      categoryId: 'cartes',
      priceCents: 4500,
      shippingCents: 390,
      photoKeys: overrides.photoKeys ?? [await this.uploadPhoto(seller)],
      ...overrides,
    };
  }

  async submit(seller: User, overrides: SubmitOverrides = {}): Promise<{ id: string; status: string; reasons: string[] }> {
    const { body } = await this.call('post', '/api/catalog/articles', seller)
      .send(await this.article(seller, overrides))
      .expect(201);
    return body;
  }

  setInterests(buyer: User, categoryIds: string[]): request.Test {
    return this.call('put', '/api/notifications/me/interests', buyer).send({ categoryIds });
  }

  async notifications(buyer: User): Promise<{ articleId: string; title: string; priceCents: number; read: boolean }[]> {
    return (await this.call('get', '/api/notifications/me/notifications', buyer).expect(200)).body;
  }

  // --- Événements ---

  /** Événement attendu pour un article ; échoue s'il n'arrive pas. */
  eventFor(articleId: string): Promise<ReceivedEvent> {
    return vi.waitFor(
      () => {
        const event = this.events.find(({ body }) => body.payload.articleId === articleId);
        if (!event) throw new Error(`Aucun événement pour l'article ${articleId}`);
        return event;
      },
      { timeout: 10_000, interval: 50 },
    );
  }

  /** Publie un message directement sur l'exchange, à la place de catalog-service. */
  publish(routingKey: string, body: unknown): void {
    this.channel.publish(this.exchange, routingKey, Buffer.from(JSON.stringify(body)), { persistent: true });
  }

  /** Nombre de messages dans la file des événements en échec de notification-service. */
  async deadLetters(): Promise<number> {
    const queue = `${this.exchange}.notification-service.article.publie.dead-letter`;
    return (await this.channel.checkQueue(queue)).messageCount;
  }

  /**
   * Publie un article témoin (catégorie Timbres) et attend sa notification. Les événements déjà en file ont
   * été distribués avant lui : une absence de notification se vérifie donc sans pause arbitraire.
   */
  async allEventsProcessed(): Promise<void> {
    const [seller, witness] = await Promise.all([this.user('seller'), this.user('buyer')]);
    await this.setInterests(witness, ['timbres']).expect(200);
    const { id } = await this.submit(seller, { categoryId: 'timbres' });
    await vi.waitFor(async () => expect(await this.notifications(witness)).toMatchObject([{ articleId: id }]), {
      timeout: 10_000,
      interval: 50,
    });
  }
}
