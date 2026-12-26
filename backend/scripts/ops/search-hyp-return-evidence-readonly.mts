/**
 * Read-only search for stored Hyp return / txn evidence (no secrets).
 */
import { execSync } from 'node:child_process'
import pg from 'pg'

const needle = process.argv[2]?.trim()
if (!needle) {
  console.error('Usage: search-hyp-return-evidence-readonly.mts <txn_id_or_order_ref>')
  process.exit(1)
}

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

const audits = await client.query(
  `SELECT id, event, subject_type, subject_id, metadata, created_at
   FROM security_audit_logs
   WHERE metadata::text ILIKE $1
   ORDER BY created_at DESC
   LIMIT 20`,
  [`%${needle}%`],
)

const payments = await client.query(
  `SELECT id, provider_transaction_reference, provider_session_reference, verification_status::text, status::text, updated_at
   FROM payments
   WHERE provider_transaction_reference = $1 OR provider_session_reference = $1`,
  [needle],
)

await client.end()
console.log(JSON.stringify({ audits: audits.rows, payments: payments.rows }, null, 2))