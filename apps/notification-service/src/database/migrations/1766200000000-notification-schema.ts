import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Schéma initial de notification-service (S3-04) : centres d'intérêt, notifications in-app
 * et événements déjà traités (idempotence du consommateur). SQL généré par TypeORM à partir des entités ;
 * le test migrations.int-spec.ts vérifie qu'il n'y a aucun écart.
 */
export class NotificationSchema1766200000000 implements MigrationInterface {
  name = 'NotificationSchema1766200000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "interest" (
        "user_id" character varying(64) NOT NULL,
        "category_id" character varying(40) NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_interest" PRIMARY KEY ("user_id", "category_id")
      )`);
    // Recherche des acheteurs intéressés par la catégorie d'un article publié.
    await queryRunner.query(`CREATE INDEX "IDX_interest_category" ON "interest" ("category_id")`);

    await queryRunner.query(`
      CREATE TABLE "notification" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" character varying(64) NOT NULL,
        "article_id" uuid NOT NULL,
        "category_id" character varying(40) NOT NULL,
        "title" character varying(120) NOT NULL,
        "price_cents" integer NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "read_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_notification" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(`CREATE INDEX "IDX_notification_user_created" ON "notification" ("user_id", "created_at")`);
    // Une seule notification par acheteur et par article, même si l'événement est rejoué.
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_notification_user_article" ON "notification" ("user_id", "article_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "processed_event" (
        "event_id" uuid NOT NULL,
        "type" character varying(100) NOT NULL,
        "processed_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_processed_event" PRIMARY KEY ("event_id")
      )`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "processed_event"`);
    await queryRunner.query(`DROP TABLE "notification"`);
    await queryRunner.query(`DROP TABLE "interest"`);
  }
}
