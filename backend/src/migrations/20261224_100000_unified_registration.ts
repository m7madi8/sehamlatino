import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/** Unified registration — catalog eligibility, service offerings, registration requests, order link. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  DO $$ BEGIN
    ALTER TYPE "public"."enum_orders_items_product_type" ADD VALUE IF NOT EXISTS 'private_lesson';
  EXCEPTION WHEN duplicate_object THEN null; END $$;
  DO $$ BEGIN
    ALTER TYPE "public"."enum_orders_items_product_type" ADD VALUE IF NOT EXISTS 'studio_service';
  EXCEPTION WHEN duplicate_object THEN null; END $$;
  DO $$ BEGIN
    ALTER TYPE "public"."enum_orders_items_product_type" ADD VALUE IF NOT EXISTS 'self_development';
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    CREATE TYPE "public"."enum_audience_eligibility" AS ENUM('all', 'female_only', 'male_only');
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    CREATE TYPE "public"."enum_service_pricing_mode" AS ENUM('fixed', 'quote_required');
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  ALTER TABLE "courses" ADD COLUMN IF NOT EXISTS "audience_eligibility" "enum_audience_eligibility" DEFAULT 'all' NOT NULL;
  ALTER TABLE "courses" ADD COLUMN IF NOT EXISTS "registration_pricing_mode" "enum_service_pricing_mode" DEFAULT 'fixed' NOT NULL;

  ALTER TABLE "private_lesson_offerings" ADD COLUMN IF NOT EXISTS "audience_eligibility" "enum_audience_eligibility" DEFAULT 'all' NOT NULL;
  ALTER TABLE "private_lesson_offerings" ADD COLUMN IF NOT EXISTS "pricing_mode" "enum_service_pricing_mode" DEFAULT 'quote_required' NOT NULL;
  ALTER TABLE "private_lesson_offerings" ADD COLUMN IF NOT EXISTS "default_price_minor" numeric;
  ALTER TABLE "private_lesson_offerings" ADD COLUMN IF NOT EXISTS "currency" "enum_courses_pricing_currency";

  DO $$ BEGIN
    ALTER TYPE "public"."enum_security_audit_logs_subject_type" ADD VALUE IF NOT EXISTS 'registration_request';
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TYPE "public"."enum_notification_outbox_notification_type" ADD VALUE IF NOT EXISTS 'registration_request_received';
  EXCEPTION WHEN duplicate_object THEN null; END $$;
  DO $$ BEGIN
    ALTER TYPE "public"."enum_notification_outbox_notification_type" ADD VALUE IF NOT EXISTS 'registration_payment_link';
  EXCEPTION WHEN duplicate_object THEN null; END $$;
  DO $$ BEGIN
    ALTER TYPE "public"."enum_notification_outbox_notification_type" ADD VALUE IF NOT EXISTS 'registration_rejected';
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "registration_request_id" integer;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "courses" DROP COLUMN IF EXISTS "audience_eligibility";
  ALTER TABLE "courses" DROP COLUMN IF EXISTS "registration_pricing_mode";
  ALTER TABLE "private_lesson_offerings" DROP COLUMN IF EXISTS "audience_eligibility";
  ALTER TABLE "private_lesson_offerings" DROP COLUMN IF EXISTS "pricing_mode";
  ALTER TABLE "private_lesson_offerings" DROP COLUMN IF EXISTS "default_price_minor";
  ALTER TABLE "private_lesson_offerings" DROP COLUMN IF EXISTS "currency";
  `)
}