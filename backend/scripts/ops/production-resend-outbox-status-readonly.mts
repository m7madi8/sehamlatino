/**
 * Read-only: Resend delivery status for an outbox provider reference (no secrets in output).
 * Usage: npx tsx --env-file=.env.production.local scripts/ops/production-resend-outbox-status-readonly.mts <provider_reference>
 */
import { resolveResendApiKey } from '@/lib/email-credentials'

const ref = process.argv[2]?.trim()
if (!ref) {
  console.error('Usage: production-resend-outbox-status-readonly.mts <provider_reference>')
  process.exit(1)
}

const apiKey = resolveResendApiKey(process.env)
if (!apiKey) {
  console.error(JSON.stringify({ ok: false, reason: 'resend_not_configured_locally' }))
  process.exit(1)
}

const res = await fetch(`https://api.resend.com/emails/${encodeURIComponent(ref)}`, {
  headers: { Authorization: `Bearer ${apiKey}` },
})
const body = (await res.json().catch(() => ({}))) as {
  last_event?: string
  created_at?: string
  subject?: string
}
console.log(
  JSON.stringify({
    ok: res.ok,
    httpStatus: res.status,
    lastEvent: body.last_event ?? null,
    createdAt: body.created_at ?? null,
    subject: body.subject ? '(present)' : null,
  }),
)