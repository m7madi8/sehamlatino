/**
 * Read-only: registration request, linked order, payments, notifications.
 * Usage: npx tsx scripts/ops/production-read-registration-request-readonly.mts REG-20261226-990EA9D773
 */
import { execSync } from 'node:child_process'
import pg from 'pg'

const ref = process.argv[2]?.trim()
if (!ref) {
  console.error('Usage: production-read-registration-request-readonly.mts <request_reference>')
  process.exit(1)
}

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out
  .split(/\r?\n/)
  .map((l) => l.trim())
  .find((l) => l.startsWith('postgres'))
if (!line) throw new Error('No connection string')

const client = new pg.Client({ connectionString: line, connectionTimeoutMillis: 30_000 })
await client.connect()

const request = await client.query(
  `SELECT id, request_reference, status, service_kind::text AS service_kind,
          full_name, email, whatsapp_e164, promo_code, preferred_locale::text AS preferred_locale,
          created_at, updated_at
   FROM registration_requests WHERE request_reference = $1`,
  [ref],
)

const rrId = request.rows[0]?.id as number | undefined

const orders = rrId
  ? await client.query(
      `SELECT id, order_reference, order_status::text, payment_status::text, fulfillment_status::text,
              currency::text, total_minor, expires_at, created_at, updated_at
       FROM orders WHERE registration_request_id = $1 ORDER BY id`,
      [rrId],
    )
  : { rows: [] }

const orderIds = orders.rows.map((r) => r.id as number)

const payments =
  orderIds.length > 0
    ? await client.query(
        `SELECT id, order_id, status::text, verification_status::text, provider, amount_minor,
                currency::text, provider_transaction_reference, provider_session_reference,
                verified_at, created_at, updated_at
         FROM payments WHERE order_id = ANY($1::int[]) ORDER BY id`,
        [orderIds],
      )
    : { rows: [] }

const items =
  orderIds.length > 0
    ? await client.query(
        `SELECT _parent_id, product_type::text, title_snapshot, slug_snapshot, gift_product_id, course_id
         FROM orders_items WHERE _parent_id = ANY($1::int[])`,
        [orderIds],
      )
    : { rows: [] }

const outbox =
  orderIds.length > 0
    ? await client.query(
        `SELECT id, event_reference, notification_type::text, status::text, locale::text,
                created_at, sent_at, failure_reason, payload_summary
         FROM notification_outbox
         WHERE event_reference = $2
            OR event_reference IN (SELECT order_reference FROM orders WHERE id = ANY($1::int[]))
         ORDER BY id DESC LIMIT 20`,
        [orderIds, ref],
      )
    : await client.query(
        `SELECT id, event_reference, notification_type::text, status::text, locale::text,
                created_at, sent_at, failure_reason, payload_summary
         FROM notification_outbox WHERE event_reference = $1 ORDER BY id DESC LIMIT 20`,
        [ref],
      )

await client.end()

const redact = (rows: Record<string, unknown>[]) =>
  rows.map((row) => {
    const next = { ...row }
    if (typeof next.email === 'string') next.email = '[redacted]'
    if (typeof next.full_name === 'string') next.full_name = '[redacted]'
    if (typeof next.whatsapp_e164 === 'string') next.whatsapp_e164 = '[redacted]'
    return next
  })

console.log(
  JSON.stringify(
    {
      requestReference: ref,
      request: redact(request.rows),
      orders: orders.rows,
      orderItems: items.rows,
      payments: payments.rows,
      notificationOutbox: outbox.rows,
    },
    null,
    2,
  ),
)