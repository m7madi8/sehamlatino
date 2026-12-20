import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/**
 * Gift purchases can be completed without a student account.
 * Course orders keep a student. Guest gift retries are keyed by sender email hash.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "orders" ALTER COLUMN "student_id" DROP NOT NULL;

    ALTER TABLE "checkout_idempotency" ALTER COLUMN "student_id" DROP NOT NULL;
    ALTER TABLE "checkout_idempotency" ADD COLUMN IF NOT EXISTS "guest_key" varchar;

    CREATE INDEX IF NOT EXISTS "checkout_idempotency_guest_key_idx"
      ON "checkout_idempotency" USING btree ("guest_key");

    CREATE UNIQUE INDEX IF NOT EXISTS "checkout_idempotency_guest_idempotency_key_idx"
      ON "checkout_idempotency" USING btree ("guest_key", "idempotency_key")
      WHERE "guest_key" IS NOT NULL;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP INDEX IF EXISTS "checkout_idempotency_guest_idempotency_key_idx";
    DROP INDEX IF EXISTS "checkout_idempotency_guest_key_idx";

    DELETE FROM "checkout_idempotency" WHERE "student_id" IS NULL;
    ALTER TABLE "checkout_idempotency" DROP COLUMN IF EXISTS "guest_key";
    ALTER TABLE "checkout_idempotency" ALTER COLUMN "student_id" SET NOT NULL;

    DELETE FROM "orders" WHERE "student_id" IS NULL;
    ALTER TABLE "orders" ALTER COLUMN "student_id" SET NOT NULL;
  `)
}
