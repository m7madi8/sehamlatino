import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/**
 * Exclusive gift delivery channel, explicit sender phone, and WhatsApp retry bookkeeping.
 * Nullable columns so vouchers issued before this migration keep their current behavior.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "gift_vouchers"
      ADD COLUMN IF NOT EXISTS "delivery_channel" varchar,
      ADD COLUMN IF NOT EXISTS "sender_phone_e164" varchar,
      ADD COLUMN IF NOT EXISTS "whatsapp_attempt_count" numeric DEFAULT 0,
      ADD COLUMN IF NOT EXISTS "whatsapp_next_attempt_at" timestamp(3) with time zone,
      ADD COLUMN IF NOT EXISTS "whatsapp_idempotency_key" varchar;

    CREATE UNIQUE INDEX IF NOT EXISTS "gift_vouchers_whatsapp_idempotency_key_idx"
      ON "gift_vouchers" USING btree ("whatsapp_idempotency_key");

    CREATE INDEX IF NOT EXISTS "gift_vouchers_whatsapp_next_attempt_idx"
      ON "gift_vouchers" USING btree ("whatsapp_next_attempt_at");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP INDEX IF EXISTS "gift_vouchers_whatsapp_next_attempt_idx";
    DROP INDEX IF EXISTS "gift_vouchers_whatsapp_idempotency_key_idx";

    ALTER TABLE "gift_vouchers"
      DROP COLUMN IF EXISTS "whatsapp_idempotency_key",
      DROP COLUMN IF EXISTS "whatsapp_next_attempt_at",
      DROP COLUMN IF EXISTS "whatsapp_attempt_count",
      DROP COLUMN IF EXISTS "sender_phone_e164",
      DROP COLUMN IF EXISTS "delivery_channel";
  `)
}
