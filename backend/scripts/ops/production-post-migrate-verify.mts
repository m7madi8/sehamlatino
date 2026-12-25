/**
 * Read-only verification on Neon production after LATINO5VIP migration.
 */
import { execSync } from 'node:child_process'
import pg from 'pg'

const PROJECT_ID = 'autumn-glitter-07142316'
const EXPECTED_HOST = 'ep-shy-haze-bg0sfm9x.c-9.eu-central-1.aws.neon.tech'

function productionDirectUrl(): string {
  const out = execSync(`neon connection-string production --project-id ${PROJECT_ID}`, {
    encoding: 'utf8',
    env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
  })
  const line = out
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.startsWith('postgres'))
  if (!line) throw new Error('No connection string')
  const u = new URL(line.replace(/^postgresql:/, 'postgres:'))
  if (u.hostname !== EXPECTED_HOST) throw new Error(`Wrong host ${u.hostname}`)
  return line
}

const client = new pg.Client({
  connectionString: productionDirectUrl(),
  connectionTimeoutMillis: 30_000,
})
await client.connect()

const migrated = await client.query<{ name: string }>(
  `SELECT name FROM payload_migrations WHERE name = $1 LIMIT 1`,
  ['20261224_120000_latino5vip_99_percent'],
)

const promo = await client.query<{
  code: string
  course_slug: string
  discount_kind: string
  percent_off: string
  repeatable_per_student: boolean
}>(
  `SELECT code, course_slug, discount_kind, percent_off::text, repeatable_per_student
   FROM promo_codes WHERE code = 'LATINO5VIP' LIMIT 1`,
)

const mohamed = await client.query<{ code: string; course_slug: string; percent_off: string }>(
  `SELECT code, course_slug, percent_off::text FROM promo_codes WHERE code = 'MOHAMED100' LIMIT 1`,
)

const cols = await client.query<{ column_name: string }>(
  `SELECT column_name FROM information_schema.columns
   WHERE table_name = 'registration_requests' AND column_name = 'promo_code'`,
)

const idx = await client.query<{ indexname: string }>(
  `SELECT indexname FROM pg_indexes WHERE tablename = 'promo_redemptions' AND indexname LIKE '%once%'`,
)

const redemptionCount = await client.query<{ n: string }>(
  `SELECT COUNT(*)::text AS n FROM promo_redemptions`,
)

await client.end()

const row = promo.rows[0]
console.log(
  JSON.stringify(
    {
      migrationRecorded: migrated.rowCount === 1,
      latino5vip: row
        ? {
            courseSlug: row.course_slug,
            discountKind: row.discount_kind,
            percentOff: Number(row.percent_off),
            repeatablePerStudent: row.repeatable_per_student,
          }
        : null,
      mohamed100Unchanged: mohamed.rows[0] ?? null,
      registrationPromoCodeColumn: cols.rowCount === 1,
      partialRedemptionIndex: idx.rows[0]?.indexname ?? null,
      promoRedemptionRows: Number(redemptionCount.rows[0]?.n ?? 0),
    },
    null,
    2,
  ),
)