import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  DO $$ BEGIN
    ALTER TYPE "public"."enum_notification_outbox_status" ADD VALUE IF NOT EXISTS 'processing';
  EXCEPTION WHEN duplicate_object THEN null; END $$;

  CREATE INDEX IF NOT EXISTS "notification_outbox_worker_pick_idx"
    ON "notification_outbox" USING btree ("status", "next_attempt_at", "created_at");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DROP INDEX IF EXISTS "notification_outbox_worker_pick_idx";
  `)
}