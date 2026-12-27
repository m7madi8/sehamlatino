/**
 * Idempotent repair: paid registration orders missing invoice or invoice_email outbox.
 * Uses service layer only — no manual payment/order row edits, no Hyp VERIFY replay.
 */
import { execSync } from 'node:child_process'

const limit = Number(process.argv[2] ?? '30')
if (!Number.isFinite(limit) || limit < 1 || limit > 100) {
  console.error('Usage: production-recover-registration-invoices.mts [limit=30]')
  process.exit(1)
}

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const dbUrl = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!.trim()
process.env.SEHAM_OPS_DATABASE_URL = dbUrl
process.env.DATABASE_URL = dbUrl
process.env.DATABASE_URI = dbUrl
process.env.APP_ENV = 'production'
process.env.SEHAM_DEPLOYMENT_MODE = 'production'
process.env.SERVER_URL = process.env.SERVER_URL?.trim() || 'https://www.sehamlatino.co'
process.env.FRONTEND_URL = process.env.FRONTEND_URL?.trim() || 'https://www.sehamlatino.co'

const { getPayload } = await import('payload')
const { default: payloadConfig } = await import('@/payload.config')
const { reconcileRegistrationSettlementInvoices } = await import('@/services/notification-reconciliation')
const { runNotificationWorker } = await import('@/services/notification-worker')

const payload = await getPayload({ config: payloadConfig })
const repaired = await reconcileRegistrationSettlementInvoices(payload, { limit, lookbackDays: 90 })
const worker = await runNotificationWorker(payload, { limit: 20 })
console.log(
  JSON.stringify({
    repaired,
    worker: {
      claimed: worker.claimed,
      sent: worker.sent,
      failed: worker.failed,
      skipped: worker.skipped,
    },
  }),
)