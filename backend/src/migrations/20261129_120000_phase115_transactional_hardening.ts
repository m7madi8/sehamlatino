import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  DO $$ BEGIN
    ALTER TYPE "public"."enum_security_audit_logs_subject_type" ADD VALUE IF NOT EXISTS 'gift_voucher';
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TYPE "public"."enum_security_audit_logs_subject_type" ADD VALUE IF NOT EXISTS 'gift_product';
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  CREATE TYPE "public"."enum_gift_vouchers_coordination_status" AS ENUM('pending', 'coordinating', 'scheduled');

  ALTER TABLE "gift_vouchers"
    ADD COLUMN IF NOT EXISTS "coordination_status" "enum_gift_vouchers_coordination_status" DEFAULT 'pending',
    ADD COLUMN IF NOT EXISTS "service_scheduled_at" timestamp(3) with time zone,
    ADD COLUMN IF NOT EXISTS "fulfillment_enrollment_id" integer;

  ALTER TABLE "gift_vouchers"
    ADD CONSTRAINT "gift_vouchers_fulfillment_enrollment_id_enrollments_id_fk"
    FOREIGN KEY ("fulfillment_enrollment_id") REFERENCES "public"."enrollments"("id")
    ON DELETE set null ON UPDATE no action;

  CREATE UNIQUE INDEX IF NOT EXISTS "gift_vouchers_fulfillment_enrollment_id_idx"
    ON "gift_vouchers" USING btree ("fulfillment_enrollment_id")
    WHERE "fulfillment_enrollment_id" IS NOT NULL;

  CREATE TABLE IF NOT EXISTS "academy_rate_limits" (
    "bucket_key" varchar PRIMARY KEY NOT NULL,
    "count" numeric NOT NULL DEFAULT 1,
    "window_start" timestamp(3) with time zone NOT NULL
  );
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DROP TABLE IF EXISTS "academy_rate_limits";
  ALTER TABLE "gift_vouchers" DROP CONSTRAINT IF EXISTS "gift_vouchers_fulfillment_enrollment_id_enrollments_id_fk";
  DROP INDEX IF EXISTS "gift_vouchers_fulfillment_enrollment_id_idx";
  ALTER TABLE "gift_vouchers"
    DROP COLUMN IF EXISTS "fulfillment_enrollment_id",
    DROP COLUMN IF EXISTS "service_scheduled_at",
    DROP COLUMN IF EXISTS "coordination_status";
  DROP TYPE IF EXISTS "public"."enum_gift_vouchers_coordination_status";
  `)
}