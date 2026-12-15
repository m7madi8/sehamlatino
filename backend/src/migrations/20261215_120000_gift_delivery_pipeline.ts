import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/**
 * Gift delivery pipeline: sender/recipient delivery metadata, landing-page token hash,
 * encrypted redemption code, journey timestamps and WhatsApp delivery status on `gift_vouchers`.
 * Idempotent (IF NOT EXISTS) so it is safe on environments that applied schema push in dev.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    DO $$ BEGIN
      CREATE TYPE "public"."enum_gift_vouchers_whatsapp_status" AS ENUM(
        'pending', 'queued', 'sent', 'failed', 'disabled', 'skipped', 'not_configured'
      );
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;

    ALTER TABLE "gift_vouchers"
      ADD COLUMN IF NOT EXISTS "gift_reference" varchar,
      ADD COLUMN IF NOT EXISTS "sender_name" varchar,
      ADD COLUMN IF NOT EXISTS "sender_email" varchar,
      ADD COLUMN IF NOT EXISTS "recipient_whatsapp_e164" varchar,
      ADD COLUMN IF NOT EXISTS "gift_token_hash" varchar,
      ADD COLUMN IF NOT EXISTS "gift_token_cipher" varchar,
      ADD COLUMN IF NOT EXISTS "code_cipher" varchar,
      ADD COLUMN IF NOT EXISTS "gift_page_opened_at" timestamp(3) with time zone,
      ADD COLUMN IF NOT EXISTS "gift_opened_at" timestamp(3) with time zone,
      ADD COLUMN IF NOT EXISTS "coupon_revealed_at" timestamp(3) with time zone,
      ADD COLUMN IF NOT EXISTS "whatsapp_status" "enum_gift_vouchers_whatsapp_status",
      ADD COLUMN IF NOT EXISTS "whatsapp_message_id" varchar,
      ADD COLUMN IF NOT EXISTS "whatsapp_sent_at" timestamp(3) with time zone,
      ADD COLUMN IF NOT EXISTS "whatsapp_error" varchar,
      ADD COLUMN IF NOT EXISTS "journey_note" varchar;

    -- Default applies to new rows only; legacy vouchers keep NULL (never WhatsApp-delivered).
    ALTER TABLE "gift_vouchers"
      ALTER COLUMN "whatsapp_status" SET DEFAULT 'pending';

    CREATE UNIQUE INDEX IF NOT EXISTS "gift_vouchers_gift_reference_idx"
      ON "gift_vouchers" USING btree ("gift_reference");
    CREATE UNIQUE INDEX IF NOT EXISTS "gift_vouchers_gift_token_hash_idx"
      ON "gift_vouchers" USING btree ("gift_token_hash");
    CREATE INDEX IF NOT EXISTS "gift_vouchers_recipient_whatsapp_e164_idx"
      ON "gift_vouchers" USING btree ("recipient_whatsapp_e164");
    CREATE INDEX IF NOT EXISTS "gift_vouchers_whatsapp_status_idx"
      ON "gift_vouchers" USING btree ("whatsapp_status");
  `)

  // One voucher per paid order — hard idempotency backstop for issueGiftVoucherAfterPayment.
  // Skipped (with a notice) if legacy data already violates it, so the migration never blocks deploys.
  await db.execute(sql`
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM "gift_vouchers"
        WHERE "related_order_id" IS NOT NULL
        GROUP BY "related_order_id"
        HAVING COUNT(*) > 1
      ) THEN
        RAISE NOTICE 'gift_vouchers_related_order_unique_idx skipped: duplicate related_order_id rows exist';
      ELSE
        CREATE UNIQUE INDEX IF NOT EXISTS "gift_vouchers_related_order_unique_idx"
          ON "gift_vouchers" USING btree ("related_order_id")
          WHERE "related_order_id" IS NOT NULL;
      END IF;
    END $$;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP INDEX IF EXISTS "gift_vouchers_related_order_unique_idx";
    DROP INDEX IF EXISTS "gift_vouchers_whatsapp_status_idx";
    DROP INDEX IF EXISTS "gift_vouchers_recipient_whatsapp_e164_idx";
    DROP INDEX IF EXISTS "gift_vouchers_gift_token_hash_idx";
    DROP INDEX IF EXISTS "gift_vouchers_gift_reference_idx";

    ALTER TABLE "gift_vouchers"
      DROP COLUMN IF EXISTS "journey_note",
      DROP COLUMN IF EXISTS "whatsapp_error",
      DROP COLUMN IF EXISTS "whatsapp_sent_at",
      DROP COLUMN IF EXISTS "whatsapp_message_id",
      DROP COLUMN IF EXISTS "whatsapp_status",
      DROP COLUMN IF EXISTS "coupon_revealed_at",
      DROP COLUMN IF EXISTS "gift_opened_at",
      DROP COLUMN IF EXISTS "gift_page_opened_at",
      DROP COLUMN IF EXISTS "code_cipher",
      DROP COLUMN IF EXISTS "gift_token_cipher",
      DROP COLUMN IF EXISTS "gift_token_hash",
      DROP COLUMN IF EXISTS "recipient_whatsapp_e164",
      DROP COLUMN IF EXISTS "sender_email",
      DROP COLUMN IF EXISTS "sender_name",
      DROP COLUMN IF EXISTS "gift_reference";

    DROP TYPE IF EXISTS "public"."enum_gift_vouchers_whatsapp_status";
  `)
}
