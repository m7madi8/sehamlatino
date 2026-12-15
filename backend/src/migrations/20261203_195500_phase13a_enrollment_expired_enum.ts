import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/**
 * Phase 13a — add persisted enrollment status `expired`.
 *
 * Must commit in its own migration transaction before any SQL uses the new
 * enum label (PostgreSQL: "unsafe use of new value ... of enum type").
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  DO $$ BEGIN
    ALTER TYPE "public"."enum_enrollments_status" ADD VALUE IF NOT EXISTS 'expired';
  EXCEPTION WHEN duplicate_object THEN null; END $$;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  // PostgreSQL cannot safely remove enum labels.
  await db.execute(sql`SELECT 1`)
  void db
}
