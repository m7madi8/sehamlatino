import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

const migrationDir = path.dirname(fileURLToPath(import.meta.url))

/**
 * Phase 02–03 identity + Payload core tables (fresh-database bootstrap).
 * Incremental migrations 04–07 assume this foundation on empty PostgreSQL.
 */
function executableStatements(script: string): string[] {
  const stripped = script.replace(/^\uFEFF/, '')
  const withoutNoise = stripped
    .split(/\r?\n/)
    .filter((line) => {
      const t = line.trim()
      return (
        t.length > 0 &&
        !t.startsWith('--') &&
        !/^SET /i.test(t) &&
        !/^SELECT pg_catalog\.set_config/i.test(t)
      )
    })
    .join('\n')

  return withoutNoise
    .split(/;\s*\n/)
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 0)
}

export async function up({ db }: MigrateUpArgs): Promise<void> {
  const baseline = fs.readFileSync(
    path.join(migrationDir, 'sql/phase03_identity_baseline.sql'),
    'utf8',
  )
  const skipLaterPhaseRels = (statement: string): boolean => {
    if (!/payload_locked_documents_rels/i.test(statement)) return false
    return /checkout_idempotency|enrollments_id|orders_id|payments_id|refunds_id|courses_id|lessons_id/i.test(
      statement,
    )
  }

  for (const statement of executableStatements(baseline)) {
    if (skipLaterPhaseRels(statement)) continue
    await db.execute(sql.raw(`${statement};`))
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP TABLE IF EXISTS "users_sessions" CASCADE;
    DROP TABLE IF EXISTS "students_sessions" CASCADE;
    DROP TABLE IF EXISTS "users" CASCADE;
    DROP TABLE IF EXISTS "students" CASCADE;
    DROP TABLE IF EXISTS "security_audit_logs" CASCADE;
    DROP TABLE IF EXISTS "media" CASCADE;
    DROP TABLE IF EXISTS "payload_preferences_rels" CASCADE;
    DROP TABLE IF EXISTS "payload_preferences" CASCADE;
    DROP TABLE IF EXISTS "payload_locked_documents_rels" CASCADE;
    DROP TABLE IF EXISTS "payload_locked_documents" CASCADE;
    DROP TABLE IF EXISTS "payload_migrations" CASCADE;
    DROP TABLE IF EXISTS "payload_kv" CASCADE;
    DROP TYPE IF EXISTS "public"."enum_users_role";
    DROP TYPE IF EXISTS "public"."enum_students_preferred_language";
    DROP TYPE IF EXISTS "public"."enum_students_account_status";
    DROP TYPE IF EXISTS "public"."enum_security_audit_logs_subject_type";
    DROP TYPE IF EXISTS "public"."enum_security_audit_logs_actor_type";
    DROP TYPE IF EXISTS "public"."enum_media_usage";
  `)
}