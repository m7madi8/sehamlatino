import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(`
    ALTER TABLE "registration_requests"
      ADD COLUMN IF NOT EXISTS "payment_link_token_hash" varchar,
      ADD COLUMN IF NOT EXISTS "payment_link_payment_id" integer;
    CREATE UNIQUE INDEX IF NOT EXISTS "registration_requests_payment_link_token_hash_idx"
      ON "registration_requests" USING btree ("payment_link_token_hash")
      WHERE "payment_link_token_hash" IS NOT NULL;
    DO $$ BEGIN
      ALTER TABLE "registration_requests"
        ADD CONSTRAINT "registration_requests_payment_link_payment_id_payments_id_fk"
        FOREIGN KEY ("payment_link_payment_id") REFERENCES "public"."payments"("id")
        ON DELETE SET NULL ON UPDATE NO ACTION;
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(`
    ALTER TABLE "registration_requests" DROP CONSTRAINT IF EXISTS "registration_requests_payment_link_payment_id_payments_id_fk";
    DROP INDEX IF EXISTS "registration_requests_payment_link_token_hash_idx";
    ALTER TABLE "registration_requests" DROP COLUMN IF EXISTS "payment_link_payment_id", DROP COLUMN IF EXISTS "payment_link_token_hash";
  `)
}
