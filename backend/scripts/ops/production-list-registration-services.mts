/**
 * Read-only: list registration-eligible services with fixed ILS prices on Neon production.
 */
import { execSync } from 'node:child_process'
import pg from 'pg'

const PROJECT_ID = 'autumn-glitter-07142316'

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
  return line
}

const client = new pg.Client({ connectionString: productionDirectUrl(), connectionTimeoutMillis: 30_000 })
await client.connect()

const courses = await client.query<{
  slug: string
  purchasable: boolean
  amount_minor: string | null
}>(
  `SELECT c.slug,
          c.purchasable,
          (
            SELECT (p->>'amountMinor')::text
            FROM jsonb_array_elements(c.pricing::jsonb) p
            WHERE p->>'currency' = 'ILS' AND COALESCE((p->>'enabled')::boolean, true) = true
            ORDER BY (p->>'amountMinor')::int ASC NULLS LAST
            LIMIT 1
          ) AS amount_minor
   FROM courses c
   WHERE c._status = 'published' AND c.purchasable = true
   ORDER BY 3 NULLS LAST`,
)

const offerings = await client.query<{
  slug: string
  kind: string
  pricing_mode: string
  amount_minor: string | null
}>(
  `SELECT slug, kind, pricing_mode, default_price_minor::text AS amount_minor
   FROM service_offerings
   WHERE status = 'published' AND pricing_mode = 'fixed' AND kind::text NOT ILIKE '%gift%'
   ORDER BY default_price_minor ASC NULLS LAST`,
)

const privateLessons = await client.query<{
  slug: string
  amount_minor: string | null
}>(
  `SELECT slug, default_price_minor::text AS amount_minor
   FROM private_lesson_offerings
   WHERE status = 'published' AND default_price_minor IS NOT NULL
   ORDER BY default_price_minor ASC`,
)

await client.end()

console.log(
  JSON.stringify(
    {
      courses: courses.rows,
      serviceOfferings: offerings.rows,
      privateLessonOfferings: privateLessons.rows,
    },
    null,
    2,
  ),
)