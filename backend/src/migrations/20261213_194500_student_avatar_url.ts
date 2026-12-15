import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/** Store optional HTTPS avatar URL (Google profile image) on students. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "students" ADD COLUMN IF NOT EXISTS "avatar_url" varchar;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "students" DROP COLUMN IF EXISTS "avatar_url";
  `)
}
