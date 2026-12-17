import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Schéma initial du catalogue (S3-02) : catégories, boutiques, articles, photos, historique des prix.
 * SQL généré par TypeORM à partir des entités (le test migrations.int-spec.ts vérifie qu'il n'y a aucun écart),
 * puis complété par les catégories de départ.
 * Le prix n'a pas de CHECK : un article refusé pour prix anormal (ABNORMAL_PRICE) est conservé avec son prix.
 */
export class InitialSchema1766000000000 implements MigrationInterface {
  name = 'InitialSchema1766000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "category" (
        "id" character varying(40) NOT NULL,
        "name" character varying(80) NOT NULL,
        CONSTRAINT "PK_category" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(`
      CREATE TABLE "shop" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "seller_id" character varying(64) NOT NULL,
        "name" character varying(80) NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_shop" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(`CREATE INDEX "IDX_shop_seller" ON "shop" ("seller_id")`);

    await queryRunner.query(`
      CREATE TABLE "article" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "shop_id" uuid NOT NULL,
        "seller_id" character varying(64) NOT NULL,
        "category_id" character varying(40) NOT NULL,
        "title" character varying(120) NOT NULL,
        "description" text NOT NULL,
        "price_cents" integer NOT NULL,
        "shipping_cents" integer NOT NULL,
        "currency" character(3) NOT NULL DEFAULT 'EUR',
        "status" character varying(20) NOT NULL,
        "reasons" jsonb NOT NULL DEFAULT '[]',
        "published_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "CHK_article_shipping" CHECK (shipping_cents >= 0),
        CONSTRAINT "CHK_article_status" CHECK (status IN ('PENDING_REVIEW', 'PUBLISHED', 'REFUSED', 'MANUAL_REVIEW')),
        CONSTRAINT "PK_article" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(`CREATE INDEX "IDX_article_seller" ON "article" ("seller_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_article_status_published" ON "article" ("status", "published_at")`);
    await queryRunner.query(`CREATE INDEX "IDX_article_category_status" ON "article" ("category_id", "status")`);

    await queryRunner.query(`
      CREATE TABLE "article_photo" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "article_id" uuid NOT NULL,
        "object_key" character varying(255) NOT NULL,
        "position" smallint NOT NULL,
        CONSTRAINT "CHK_article_photo_position" CHECK (position BETWEEN 0 AND 4),
        CONSTRAINT "PK_article_photo" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(`CREATE INDEX "IDX_article_photo_article" ON "article_photo" ("article_id")`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_article_photo_object_key" ON "article_photo" ("object_key")`);

    await queryRunner.query(`
      CREATE TABLE "price_history" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "article_id" uuid NOT NULL,
        "price_cents" integer NOT NULL,
        "recorded_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_price_history" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(`CREATE INDEX "IDX_price_history_article" ON "price_history" ("article_id")`);

    await queryRunner.query(
      `ALTER TABLE "article" ADD CONSTRAINT "FK_article_shop" FOREIGN KEY ("shop_id") REFERENCES "shop"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "article" ADD CONSTRAINT "FK_article_category" FOREIGN KEY ("category_id") REFERENCES "category"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "article_photo" ADD CONSTRAINT "FK_article_photo_article" FOREIGN KEY ("article_id") REFERENCES "article"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "price_history" ADD CONSTRAINT "FK_price_history_article" FOREIGN KEY ("article_id") REFERENCES "article"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );

    await queryRunner.query(`
      INSERT INTO "category" ("id", "name") VALUES
        ('cartes', 'Cartes à collectionner'),
        ('monnaies', 'Monnaies'),
        ('timbres', 'Timbres'),
        ('vinyles', 'Vinyles'),
        ('figurines', 'Figurines'),
        ('montres', 'Montres'),
        ('livres-bd', 'Livres et bandes dessinées')`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "price_history"`);
    await queryRunner.query(`DROP TABLE "article_photo"`);
    await queryRunner.query(`DROP TABLE "article"`);
    await queryRunner.query(`DROP TABLE "shop"`);
    await queryRunner.query(`DROP TABLE "category"`);
  }
}
