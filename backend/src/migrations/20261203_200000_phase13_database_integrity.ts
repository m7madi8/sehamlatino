import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/**
 * Phase 13 — database integrity hardening
 * - Persist enrollment `expired` status + partial unique live entitlement slot
 * - Enforce integer minor-unit money columns (numeric(20,0) + non-negative checks)
 *
 * Preflight refuses to proceed when duplicate live enrollments or fractional money exist.
 * Never silently deletes or merges conflicting rows.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  // Requires prior migration 20261203_195500_phase13a_enrollment_expired_enum
  // (new enum labels cannot be used until the adding transaction commits).
  await db.execute(sql`
  -- Mark time-expired live rows as expired (preserves history; does not delete).
  UPDATE "enrollments"
  SET "status" = 'expired',
      "updated_at" = now()
  WHERE "status" IN ('scheduled', 'active')
    AND "expires_at" IS NOT NULL
    AND "expires_at" <= now();

  -- Preflight: refuse if more than one live entitlement remains for any student+course.
  DO $$
  DECLARE
    conflict_count integer;
    sample text;
  BEGIN
    SELECT COUNT(*)::int, MIN(student_id::text || ':' || course_id::text)
      INTO conflict_count, sample
    FROM (
      SELECT student_id, course_id
      FROM enrollments
      WHERE status IN ('scheduled', 'active')
      GROUP BY student_id, course_id
      HAVING COUNT(*) > 1
    ) dups;

    IF conflict_count > 0 THEN
      RAISE EXCEPTION
        'phase13 integrity preflight failed: % duplicate live enrollment pair(s) (sample %). Resolve manually before migrating — no automatic merge/delete.',
        conflict_count, sample;
    END IF;
  END $$;

  CREATE UNIQUE INDEX IF NOT EXISTS "enrollments_live_student_course_uidx"
    ON "public"."enrollments" ("student_id", "course_id")
    WHERE "status" IN ('scheduled', 'active');
  `)

  await db.execute(sql`
  -- 2) Monetary integrity preflight: refuse fractional *_minor values (no silent truncation).
  DO $$
  DECLARE
    bad integer := 0;
  BEGIN
    SELECT (
      (SELECT COUNT(*) FROM orders WHERE subtotal_minor IS NOT NULL AND subtotal_minor <> trunc(subtotal_minor)) +
      (SELECT COUNT(*) FROM orders WHERE discount_minor IS NOT NULL AND discount_minor <> trunc(discount_minor)) +
      (SELECT COUNT(*) FROM orders WHERE tax_minor IS NOT NULL AND tax_minor <> trunc(tax_minor)) +
      (SELECT COUNT(*) FROM orders WHERE total_minor IS NOT NULL AND total_minor <> trunc(total_minor)) +
      (SELECT COUNT(*) FROM orders_items WHERE unit_price_minor IS NOT NULL AND unit_price_minor <> trunc(unit_price_minor)) +
      (SELECT COUNT(*) FROM orders_items WHERE line_total_minor IS NOT NULL AND line_total_minor <> trunc(line_total_minor)) +
      (SELECT COUNT(*) FROM payments WHERE amount_minor IS NOT NULL AND amount_minor <> trunc(amount_minor)) +
      (SELECT COUNT(*) FROM refunds WHERE amount_minor IS NOT NULL AND amount_minor <> trunc(amount_minor)) +
      (SELECT COUNT(*) FROM courses_pricing WHERE amount_minor IS NOT NULL AND amount_minor <> trunc(amount_minor)) +
      (SELECT COUNT(*) FROM gift_products_pricing WHERE amount_minor IS NOT NULL AND amount_minor <> trunc(amount_minor))
    )::int INTO bad;

    IF bad > 0 THEN
      RAISE EXCEPTION
        'phase13 integrity preflight failed: % fractional *_minor value(s) exist. Correct data manually before migrating — no silent rounding.',
        bad;
    END IF;
  END $$;

  -- Keep Payload-compatible numeric columns. Do NOT cast to numeric(p,0): PostgreSQL would
  -- silently round fractional inserts. Integer semantics are enforced by CHECK instead.
  ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_subtotal_minor_integer_nonneg";
  ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_discount_minor_integer_nonneg";
  ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_tax_minor_integer_nonneg";
  ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_total_minor_integer_nonneg";
  ALTER TABLE "orders" ADD CONSTRAINT "orders_subtotal_minor_integer_nonneg"
    CHECK ("subtotal_minor" = trunc("subtotal_minor") AND "subtotal_minor" >= 0);
  ALTER TABLE "orders" ADD CONSTRAINT "orders_discount_minor_integer_nonneg"
    CHECK ("discount_minor" = trunc("discount_minor") AND "discount_minor" >= 0);
  ALTER TABLE "orders" ADD CONSTRAINT "orders_tax_minor_integer_nonneg"
    CHECK ("tax_minor" = trunc("tax_minor") AND "tax_minor" >= 0);
  ALTER TABLE "orders" ADD CONSTRAINT "orders_total_minor_integer_nonneg"
    CHECK ("total_minor" = trunc("total_minor") AND "total_minor" >= 0);

  ALTER TABLE "orders_items" DROP CONSTRAINT IF EXISTS "orders_items_unit_price_minor_integer_nonneg";
  ALTER TABLE "orders_items" DROP CONSTRAINT IF EXISTS "orders_items_line_total_minor_integer_nonneg";
  ALTER TABLE "orders_items" ADD CONSTRAINT "orders_items_unit_price_minor_integer_nonneg"
    CHECK ("unit_price_minor" = trunc("unit_price_minor") AND "unit_price_minor" >= 0);
  ALTER TABLE "orders_items" ADD CONSTRAINT "orders_items_line_total_minor_integer_nonneg"
    CHECK ("line_total_minor" = trunc("line_total_minor") AND "line_total_minor" >= 0);

  ALTER TABLE "payments" DROP CONSTRAINT IF EXISTS "payments_amount_minor_integer_nonneg";
  ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_minor_integer_nonneg"
    CHECK ("amount_minor" = trunc("amount_minor") AND "amount_minor" >= 0);

  ALTER TABLE "refunds" DROP CONSTRAINT IF EXISTS "refunds_amount_minor_integer_nonneg";
  ALTER TABLE "refunds" ADD CONSTRAINT "refunds_amount_minor_integer_nonneg"
    CHECK ("amount_minor" = trunc("amount_minor") AND "amount_minor" >= 0);

  ALTER TABLE "courses_pricing" DROP CONSTRAINT IF EXISTS "courses_pricing_amount_minor_integer_nonneg";
  ALTER TABLE "courses_pricing" ADD CONSTRAINT "courses_pricing_amount_minor_integer_nonneg"
    CHECK ("amount_minor" = trunc("amount_minor") AND "amount_minor" >= 0);

  ALTER TABLE "gift_products_pricing" DROP CONSTRAINT IF EXISTS "gift_products_pricing_amount_minor_integer_nonneg";
  ALTER TABLE "gift_products_pricing" ADD CONSTRAINT "gift_products_pricing_amount_minor_integer_nonneg"
    CHECK ("amount_minor" = trunc("amount_minor") AND "amount_minor" >= 0);
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "gift_products_pricing" DROP CONSTRAINT IF EXISTS "gift_products_pricing_amount_minor_integer_nonneg";
  ALTER TABLE "courses_pricing" DROP CONSTRAINT IF EXISTS "courses_pricing_amount_minor_integer_nonneg";
  ALTER TABLE "refunds" DROP CONSTRAINT IF EXISTS "refunds_amount_minor_integer_nonneg";
  ALTER TABLE "payments" DROP CONSTRAINT IF EXISTS "payments_amount_minor_integer_nonneg";
  ALTER TABLE "orders_items" DROP CONSTRAINT IF EXISTS "orders_items_line_total_minor_integer_nonneg";
  ALTER TABLE "orders_items" DROP CONSTRAINT IF EXISTS "orders_items_unit_price_minor_integer_nonneg";
  ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_total_minor_integer_nonneg";
  ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_tax_minor_integer_nonneg";
  ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_discount_minor_integer_nonneg";
  ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_subtotal_minor_integer_nonneg";

  DROP INDEX IF EXISTS "enrollments_live_student_course_uidx";
  -- Enum value 'expired' is left in place (PostgreSQL cannot safely remove enum labels).
  `)
}
