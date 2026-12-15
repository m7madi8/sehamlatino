import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/** Phase 2D — payment / invoice notification types for Resend email automation. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  DO $$ BEGIN
    ALTER TYPE "public"."enum_notification_outbox_notification_type" ADD VALUE IF NOT EXISTS 'payment_confirmation';
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  DO $$ BEGIN
    ALTER TYPE "public"."enum_notification_outbox_notification_type" ADD VALUE IF NOT EXISTS 'invoice_email';
  EXCEPTION WHEN duplicate_object THEN null; END $$;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  void db
}