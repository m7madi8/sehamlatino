import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/**
 * LATINO5VIP: 99% off all eligible paid services (not gifts).
 * Repeatable per student; promo_redemptions enforces one row per order.
 *
 * Rollback: `down` is for dev only. After repeat LATINO5VIP use, restoring unique
 * (promo_id, student_id) may fail — restore from backup instead of `down` on Production.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "promo_codes"
      ADD COLUMN IF NOT EXISTS "repeatable_per_student" boolean DEFAULT false NOT NULL;

    ALTER TABLE "promo_redemptions"
      ADD COLUMN IF NOT EXISTS "enforce_student_once" boolean DEFAULT true NOT NULL;

    ALTER TABLE "promo_redemptions" ALTER COLUMN "student_id" DROP NOT NULL;

    DROP INDEX IF EXISTS "promo_redemptions_promo_student_idx";

    CREATE UNIQUE INDEX IF NOT EXISTS "promo_redemptions_promo_student_once_idx"
      ON "promo_redemptions" ("promo_id", "student_id")
      WHERE "enforce_student_once" = true AND "student_id" IS NOT NULL;

    ALTER TABLE "registration_requests"
      ADD COLUMN IF NOT EXISTS "promo_code" varchar;

    UPDATE "promo_codes"
    SET
      "course_slug" = '*',
      "discount_kind" = 'percent_off',
      "percent_off" = 99,
      "fixed_final_price_minor" = NULL,
      "fixed_final_currency" = NULL,
      "repeatable_per_student" = true,
      "max_redemptions_per_student" = 999999,
      "max_total_redemptions" = NULL,
      "enabled" = true,
      "notes" = 'VIP 99% off eligible paid services (not gifts). Server-side math: floor(subtotal*0.99) discount.',
      "updated_at" = now()
    WHERE "code" = 'LATINO5VIP';

    UPDATE "promo_redemptions" pr
    SET "enforce_student_once" = false
    FROM "promo_codes" pc
    WHERE pr."promo_id" = pc."id" AND pc."code" = 'LATINO5VIP';
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "registration_requests" DROP COLUMN IF EXISTS "promo_code";

    UPDATE "promo_codes"
    SET
      "course_slug" = 'bachata-lady-style',
      "discount_kind" = 'fixed_final_price',
      "percent_off" = NULL,
      "fixed_final_price_minor" = 500,
      "fixed_final_currency" = 'ILS',
      "repeatable_per_student" = false,
      "max_redemptions_per_student" = 1,
      "notes" = 'VIP fixed checkout — 5 ILS final on Bachata Lady Style only.',
      "updated_at" = now()
    WHERE "code" = 'LATINO5VIP';

    DROP INDEX IF EXISTS "promo_redemptions_promo_student_once_idx";

    UPDATE "promo_redemptions" pr
    SET "enforce_student_once" = true
    FROM "promo_codes" pc
    WHERE pr."promo_id" = pc."id" AND pc."code" = 'LATINO5VIP';

    ALTER TABLE "promo_redemptions" DROP COLUMN IF EXISTS "enforce_student_once";

    -- Fails if duplicate (promo_id, student_id) exists after repeat LATINO5VIP use.
    CREATE UNIQUE INDEX IF NOT EXISTS "promo_redemptions_promo_student_idx"
      ON "promo_redemptions" ("promo_id", "student_id");

    ALTER TABLE "promo_redemptions" ALTER COLUMN "student_id" SET NOT NULL;

    ALTER TABLE "promo_codes" DROP COLUMN IF EXISTS "repeatable_per_student";
  `)
}