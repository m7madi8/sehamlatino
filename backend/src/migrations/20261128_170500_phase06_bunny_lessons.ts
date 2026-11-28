import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * Phase 06 — lesson video verification metadata (Bunny Stream playback).
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(
    sql`DO $$ BEGIN CREATE TYPE "public"."enum_lessons_video_configuration_status" AS ENUM('unconfigured', 'configured'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  )
  await db.execute(
    sql`DO $$ BEGIN CREATE TYPE "public"."enum_lessons_video_verification_status" AS ENUM('unverified', 'verified', 'failed'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  )

  await db.execute(sql`
    ALTER TABLE "lessons"
      ADD COLUMN IF NOT EXISTS "video_configuration_status" "enum_lessons_video_configuration_status" DEFAULT 'unconfigured',
      ADD COLUMN IF NOT EXISTS "video_verification_status" "enum_lessons_video_verification_status" DEFAULT 'unverified',
      ADD COLUMN IF NOT EXISTS "video_verified_at" timestamp(3) with time zone;
  `)

  await db.execute(sql`
    UPDATE "lessons"
    SET
      "video_configuration_status" = CASE
        WHEN "bunny_video_id" IS NOT NULL AND TRIM("bunny_video_id") <> '' THEN 'configured'::"enum_lessons_video_configuration_status"
        ELSE 'unconfigured'::"enum_lessons_video_configuration_status"
      END,
      "video_configured" = CASE
        WHEN "bunny_video_id" IS NOT NULL AND TRIM("bunny_video_id") <> '' THEN true
        ELSE COALESCE("video_configured", false)
      END
    WHERE "video_configuration_status" IS NULL OR "video_verification_status" IS NULL;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "lessons"
      DROP COLUMN IF EXISTS "video_verified_at",
      DROP COLUMN IF EXISTS "video_verification_status",
      DROP COLUMN IF EXISTS "video_configuration_status";
  `)
  await db.execute(sql`DROP TYPE IF EXISTS "public"."enum_lessons_video_verification_status";`)
  await db.execute(sql`DROP TYPE IF EXISTS "public"."enum_lessons_video_configuration_status";`)
}