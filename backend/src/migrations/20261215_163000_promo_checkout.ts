import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/**
 * Checkout promo codes (100% internal settlement, no Hyp).
 * Seeds MOHAMED100 for bachata-lady-style — one redemption per student, no global cap.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "promo_codes" (
      "id" serial PRIMARY KEY NOT NULL,
      "code" varchar NOT NULL,
      "course_slug" varchar NOT NULL,
      "percent_off" numeric NOT NULL,
      "enabled" boolean DEFAULT true NOT NULL,
      "max_redemptions_per_student" numeric DEFAULT 1 NOT NULL,
      "max_total_redemptions" numeric,
      "notes" varchar,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS "promo_codes_code_idx" ON "promo_codes" USING btree ("code");
    CREATE INDEX IF NOT EXISTS "promo_codes_course_slug_idx" ON "promo_codes" USING btree ("course_slug");
    CREATE INDEX IF NOT EXISTS "promo_codes_updated_at_idx" ON "promo_codes" USING btree ("updated_at");
    CREATE INDEX IF NOT EXISTS "promo_codes_created_at_idx" ON "promo_codes" USING btree ("created_at");

    CREATE TABLE IF NOT EXISTS "promo_redemptions" (
      "id" serial PRIMARY KEY NOT NULL,
      "promo_id" integer NOT NULL,
      "student_id" integer NOT NULL,
      "order_id" integer NOT NULL,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS "promo_redemptions_promo_student_idx"
      ON "promo_redemptions" ("promo_id", "student_id");
    CREATE UNIQUE INDEX IF NOT EXISTS "promo_redemptions_order_idx"
      ON "promo_redemptions" ("order_id");
    CREATE INDEX IF NOT EXISTS "promo_redemptions_promo_idx" ON "promo_redemptions" ("promo_id");
    CREATE INDEX IF NOT EXISTS "promo_redemptions_student_idx" ON "promo_redemptions" ("student_id");

    DO $$ BEGIN
      ALTER TABLE "promo_redemptions" ADD CONSTRAINT "promo_redemptions_promo_id_promo_codes_id_fk"
        FOREIGN KEY ("promo_id") REFERENCES "public"."promo_codes"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;
    EXCEPTION WHEN duplicate_object THEN null; END $$;

    DO $$ BEGIN
      ALTER TABLE "promo_redemptions" ADD CONSTRAINT "promo_redemptions_student_id_students_id_fk"
        FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;
    EXCEPTION WHEN duplicate_object THEN null; END $$;

    DO $$ BEGIN
      ALTER TABLE "promo_redemptions" ADD CONSTRAINT "promo_redemptions_order_id_orders_id_fk"
        FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;
    EXCEPTION WHEN duplicate_object THEN null; END $$;

    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "promo_codes_id" integer;
    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "promo_redemptions_id" integer;

    DO $$ BEGIN
      ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_promo_codes_fk"
        FOREIGN KEY ("promo_codes_id") REFERENCES "public"."promo_codes"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
    EXCEPTION WHEN duplicate_object THEN null; END $$;

    DO $$ BEGIN
      ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_promo_redemptions_fk"
        FOREIGN KEY ("promo_redemptions_id") REFERENCES "public"."promo_redemptions"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
    EXCEPTION WHEN duplicate_object THEN null; END $$;

    CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_promo_codes_id_idx"
      ON "payload_locked_documents_rels" ("promo_codes_id");
    CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_promo_redemptions_id_idx"
      ON "payload_locked_documents_rels" ("promo_redemptions_id");

    INSERT INTO "promo_codes" (
      "code", "course_slug", "percent_off", "enabled",
      "max_redemptions_per_student", "max_total_redemptions", "notes",
      "updated_at", "created_at"
    )
    SELECT
      'MOHAMED100',
      'bachata-lady-style',
      100,
      true,
      1,
      NULL,
      'Staff 100% checkout promo — one use per student, Bachata Lady Style only.',
      now(),
      now()
    WHERE NOT EXISTS (SELECT 1 FROM "promo_codes" WHERE "code" = 'MOHAMED100');
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_promo_codes_fk";
    ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_promo_redemptions_fk";
    DROP INDEX IF EXISTS "payload_locked_documents_rels_promo_codes_id_idx";
    DROP INDEX IF EXISTS "payload_locked_documents_rels_promo_redemptions_id_idx";
    ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "promo_codes_id";
    ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "promo_redemptions_id";
    DROP TABLE IF EXISTS "promo_redemptions" CASCADE;
    DROP TABLE IF EXISTS "promo_codes" CASCADE;
  `)
}
