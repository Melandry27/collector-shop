import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Table outbox des événements métier (S3-03, US-03) : écrite dans la transaction de l'article,
 * lue par le relais vers RabbitMQ (S3-04). L'index partiel ne couvre que les événements en attente.
 */
export class Outbox1766100000000 implements MigrationInterface {
  name = 'Outbox1766100000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "outbox_event" (
        "id" uuid NOT NULL,
        "routing_key" character varying(100) NOT NULL,
        "payload" jsonb NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "published_at" TIMESTAMP WITH TIME ZONE,
        "attempts" integer NOT NULL DEFAULT '0',
        CONSTRAINT "PK_outbox_event" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_outbox_event_pending" ON "outbox_event" ("created_at") WHERE "published_at" IS NULL`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "outbox_event"`);
  }
}
