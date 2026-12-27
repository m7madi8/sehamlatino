/**
 * Read-only: list redirect query parameter NAMES for an order (no values, no SIGN/PII).
 * Requires HYP_RETURN_EVIDENCE_ENCRYPTION_KEY from `vercel env run --environment production`.
 */
import { config as loadDotenv } from 'dotenv'
import { execSync } from 'node:child_process'
import pg from 'pg'

const vercelKey = process.env.HYP_RETURN_EVIDENCE_ENCRYPTION_KEY
process.env.HYP_RETURN_EVIDENCE_ENCRYPTION_KEY = ''
loadDotenv({ override: false })
if (vercelKey?.trim()) process.env.HYP_RETURN_EVIDENCE_ENCRYPTION_KEY = vercelKey.trim()

const { decryptHypReturnQuery } = await import('@/lib/hyp-return-evidence-cipher')

const orderRef = process.argv[2]?.trim()
if (!orderRef) {
  console.error('Usage: production-evidence-redirect-keys-readonly.mts <SEA-...>')
  process.exit(1)
}

const CURRENCY_KEYS = new Set(['Currency', 'currency', 'CUR', 'Coin'])

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const dbUrl = out
  .split(/\r?\n/)
  .map((l) => l.trim())
  .find((l) => l.startsWith('postgres'))!

const client = new pg.Client({ connectionString: dbUrl })
await client.connect()

const rows = await client.query<{
  id: number
  state: string
  last_result_code: string | null
  query_ciphertext: string
  created_at: Date
}>(
  `SELECT id, state::text, last_result_code, query_ciphertext, created_at
   FROM hyp_return_evidence
   WHERE order_reference = $1
   ORDER BY id DESC`,
  [orderRef],
)

await client.end()

const reports = []
for (const row of rows.rows) {
  let paramNames: string[] = []
  let hasCurrencyField = false
  let decryptOk = false
  try {
    const raw = decryptHypReturnQuery(row.query_ciphertext)
    if (!raw) throw new Error('decrypt_failed')
    const qs = raw.startsWith('?') ? raw.slice(1) : raw
    const params = new URLSearchParams(qs.includes('=') ? qs : qs.replace(/^&/, ''))
    paramNames = [...new Set([...params.keys()])].sort()
    hasCurrencyField = paramNames.some((k) => CURRENCY_KEYS.has(k))
    decryptOk = true
  } catch {
    decryptOk = false
  }
  reports.push({
    evidenceId: row.id,
    state: row.state,
    lastResultCode: row.last_result_code,
    createdAt: row.created_at,
    decryptOk,
    redirectParamNames: paramNames,
    hasCurrencyOrCoinField: hasCurrencyField,
  })
}

console.log(JSON.stringify({ orderReference: orderRef, evidenceRows: reports }, null, 2))