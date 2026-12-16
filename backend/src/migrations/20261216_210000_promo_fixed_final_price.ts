import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/**
 * Fixed final price promos (e.g. LATINO5VIP → 5 ILS on bachata-lady-style).
 * Mutually exclusive with percent_off per row.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "promo_codes"
      ADD COLUMN IF NOT EXISTS "discount_kind" varchar DEFAULT 'percent_off' NOT NULL,
      ADD COLUMN IF NOT EXISTS "fixed_final_price_minor" numeric,
      ADD COLUMN IF NOT EXISTS "fixed_final_currency" varchar;

    UPDATE "promo_codes"
    SET "discount_kind" = 'percent_off'
    WHERE "discount_kind" IS NULL OR "discount_kind" = '';

    ALTER TABLE "promo_codes" ALTER COLUMN "percent_off" DROP NOT NULL;

    INSERT INTO "promo_codes" (
      "code", "course_slug", "discount_kind", "percent_off",
      "fixed_final_price_minor", "fixed_final_currency",
      "enabled", "max_redemptions_per_student", "max_total_redemptions", "notes",
      "updated_at", "created_at"
    )
    SELECT
      'LATINO5VIP',
      'bachata-lady-style',
      'fixed_final_price',
      NULL,
      500,
      'ILS',
      true,
      1,
      NULL,
      'VIP fixed checkout — 5 ILS final on Bachata Lady Style only. Adjust fixed_final_price_minor in DB.',
      now(),
      now()
    WHERE NOT EXISTS (SELECT 1 FROM "promo_codes" WHERE "code" = 'LATINO5VIP');
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DELETE FROM "promo_codes" WHERE "code" = 'LATINO5VIP';
    ALTER TABLE "promo_codes"
      DROP COLUMN IF EXISTS "fixed_final_currency",
      DROP COLUMN IF EXISTS "fixed_final_price_minor",
      DROP COLUMN IF EXISTS "discount_kind";
    ALTER TABLE "promo_codes" ALTER COLUMN "percent_off" SET NOT NULL;
  `)
}