/**
 * Read-only: notification outbox queue vs send latency (recent sent rows).
 */
import { execSync } from 'node:child_process'
import pg from 'pg'

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!
const client = new pg.Client({ connectionString: line })
await client.connect()

const rows = await client.query<{
  id: string
  event_reference: string
  notification_type: string
  status: string
  recipient: string
  attempt_count: string
  created_at: Date
  updated_at: Date
  sent_at: Date | null
  next_attempt_at: Date | null
  provider_reference: string | null
  failure_reason: string | null
}>(
  `
  SELECT id,
         event_reference,
         notification_type::text,
         status::text,
         recipient,
         attempt_count::text,
         created_at,
         updated_at,
         sent_at,
         next_attempt_at,
         provider_reference,
         failure_reason
  FROM notification_outbox
  WHERE status::text = 'sent'
    AND sent_at IS NOT NULL
    AND created_at > NOW() - INTERVAL '14 days'
  ORDER BY sent_at DESC
  LIMIT 25
  `,
)

function sec(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 1000)
}

const samples = rows.rows.map((r) => {
  const created = r.created_at
  const sent = r.sent_at!
  const updated = r.updated_at
  const queueWaitSec = sec(created, sent)
  const processingSec = sec(created, updated)
  const providerRefIsResend =
    r.provider_reference != null &&
    !String(r.provider_reference).startsWith('proc:') &&
  String(r.provider_reference).length > 0
  return {
    id: r.id,
    type: r.notification_type,
    recipient: r.recipient.replace(/(.{2}).+(@.+)/, '$1***$2'),
    created_at: created.toISOString(),
    sent_at: sent.toISOString(),
    updated_at: updated.toISOString(),
    queue_wait_sec: queueWaitSec,
    created_to_updated_sec: processingSec,
    attempt_count: Number(r.attempt_count),
    provider_reference_prefix: r.provider_reference?.slice(0, 12) ?? null,
    provider_accepted: providerRefIsResend,
    failure_reason: r.failure_reason,
  }
})

const waits = samples.map((s) => s.queue_wait_sec).sort((a, b) => a - b)
const median =
  waits.length === 0 ? null : waits.length % 2 === 1
    ? waits[(waits.length - 1) / 2]!
    : Math.round((waits[waits.length / 2 - 1]! + waits[waits.length / 2]!) / 2)
const p90 = waits.length === 0 ? null : waits[Math.min(waits.length - 1, Math.floor(waits.length * 0.9))]!
const over10m = waits.filter((w) => w >= 600).length

const queuedNow = await client.query<{ n: string }>(
  `SELECT count(*)::text AS n FROM notification_outbox WHERE status::text = 'queued'`,
)

await client.end()

console.log(
  JSON.stringify(
    {
      sent_sample_count: samples.length,
      queued_now: Number(queuedNow.rows[0]?.n ?? 0),
      queue_wait_sec: { median, p90, max: waits[waits.length - 1] ?? null, over_10_min: over10m },
      cron_note: 'Vercel schedule */15 * * * * on notification-worker',
      samples: samples.slice(0, 12),
    },
    null,
    2,
  ),
)