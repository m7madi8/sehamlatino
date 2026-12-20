/**
 * Read-only audit: Bachata entitlements missing persisted expires_at or ambiguous activation.
 * Does not write to the database. Safe for production connection strings when run locally.
 */
import 'dotenv/config'
import pg from 'pg'

import {
  addCalendarMonthsUTC,
  computeExpiresAtUTC,
} from '../src/lib/access-policy-snapshot.js'
import { BACHATA_LADY_STYLE_SLUG } from '../src/lib/bachata-course-access.js'

const { Pool } = pg

async function main() {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) {
    console.error('DATABASE_URL is required')
    process.exit(1)
  }

  const pool = new Pool({ connectionString: databaseUrl })
  const client = await pool.connect()

  try {
    const res = await client.query<{
      enrollment_id: number
      student_id: number
      source: string
      status: string
      starts_at: Date
      expires_at: Date | null
      granted_at: Date | null
      source_reference: string | null
      snapshot_kind: string | null
      snapshot_value: number | null
      course_slug: string | null
    }>(
      `SELECT e.id AS enrollment_id,
              e.student_id,
              e.source::text AS source,
              e.status::text AS status,
              e.starts_at,
              e.expires_at,
              e.granted_at,
              e.source_reference,
              e.access_policy_snapshot_kind::text AS snapshot_kind,
              e.access_policy_snapshot_value AS snapshot_value,
              c.slug AS course_slug
       FROM enrollments e
       INNER JOIN courses c ON c.id = e.course_id
       WHERE c.slug = $1
       ORDER BY e.starts_at ASC`,
      [BACHATA_LADY_STYLE_SLUG],
    )

    console.log(`Bachata enrollments (${BACHATA_LADY_STYLE_SLUG}): ${res.rowCount} rows\n`)

    const needsBackfill: typeof res.rows = []
    const ambiguous: typeof res.rows = []

    for (const row of res.rows) {
      const activation = row.granted_at ?? row.starts_at
      if (!activation) {
        ambiguous.push(row)
        continue
      }

      if (!row.expires_at) {
        needsBackfill.push(row)
        const policyKind = row.snapshot_kind ?? 'calendar_months'
        const policyValue = row.snapshot_value ?? 12
        const derived = computeExpiresAtUTC(new Date(row.starts_at), {
          kind: policyKind as 'calendar_months' | 'fixed_days' | 'lifetime',
          value: policyValue,
        })
        console.log(
          `  [missing expires_at] enrollment=${row.enrollment_id} source=${row.source} starts=${row.starts_at.toISOString()} derived=${derived?.toISOString() ?? 'lifetime'}`,
        )
      }
    }

    if (ambiguous.length) {
      console.log('\nAmbiguous activation (no starts_at/granted_at):')
      for (const row of ambiguous) {
        console.log(`  enrollment=${row.enrollment_id} source=${row.source}`)
      }
    }

    console.log('\nSummary:')
    console.log(`  missing expires_at: ${needsBackfill.length} (runtime derives from snapshot + starts_at until backfilled)`)
    console.log(`  ambiguous activation: ${ambiguous.length}`)

    const sample = addCalendarMonthsUTC(new Date('2025-01-31T12:00:00.000Z'), 12)
    console.log(`\nCalendar-month sanity (Jan 31 + 12 mo): ${sample.toISOString()}`)
  } finally {
    client.release()
    await pool.end()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})