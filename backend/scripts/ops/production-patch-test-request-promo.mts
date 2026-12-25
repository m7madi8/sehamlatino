/**
 * Test recovery: UI sent LATINO5VIP but prod API omitted promoCode until route fix ships.
 * Patches only REG-20261224-DE229D2F36 when promo_code is still null.
 */
import { execSync } from 'node:child_process'
import pg from 'pg'

const REF = 'REG-20261224-DE229D2F36'
const CODE = 'LATINO5VIP'

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!
const client = new pg.Client({ connectionString: line })
await client.connect()
const before = await client.query(
  `SELECT id, request_reference, promo_code FROM registration_requests WHERE request_reference = $1`,
  [REF],
)
const upd = await client.query(
  `UPDATE registration_requests
   SET promo_code = $2
   WHERE request_reference = $1 AND promo_code IS NULL
   RETURNING id, request_reference, promo_code`,
  [REF, CODE],
)
await client.end()
console.log(JSON.stringify({ before: before.rows, updated: upd.rows }, null, 2))