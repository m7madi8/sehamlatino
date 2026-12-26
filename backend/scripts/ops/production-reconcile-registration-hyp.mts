/**
 * Reconcile a registration payment via Hyp VERIFY + confirmHypPaymentReturn (production only).
 *
 * Usage:
 *   npx tsx scripts/ops/production-reconcile-registration-hyp.mts REG-20261226-990EA9D773 \\
 *     --redirect-query "Id=...&CCode=0&Amount=2.9&Coin=1&Order=SEA-...&Sign=..."
 *
 * The redirect query must be the exact success-redirect string from Hyp (not the payment-link SIGN URL).
 * Without it, the script only reports local + VERIFY prerequisites (no writes).
 */
import { execSync } from 'node:child_process'
import { config as loadEnv } from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

const requestRef = process.argv[2]?.trim()
const redirectFlag = process.argv.indexOf('--redirect-query')
const redirectQuery =
  redirectFlag >= 0 ? process.argv[redirectFlag + 1]?.trim() : process.env.HYP_RECONCILE_REDIRECT_QUERY?.trim()

if (!requestRef) {
  console.error('Usage: production-reconcile-registration-hyp.mts <REG-...> [--redirect-query "..."]')
  process.exit(1)
}

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const dbUrl = out
  .split(/\r?\n/)
  .map((l) => l.trim())
  .find((l) => l.startsWith('postgres'))
if (!dbUrl) throw new Error('No production connection string')
process.env.DATABASE_URL = dbUrl
process.env.APP_ENV = 'production'
process.env.PAYMENT_PROVIDER = process.env.PAYMENT_PROVIDER ?? 'hyp'

loadEnv({ path: path.join(backendRoot, '.env.production') })
loadEnv({ path: path.join(backendRoot, '.env.production.local') })
process.env.DATABASE_URL = dbUrl
process.env.APP_ENV = 'production'

const { resetEnvCacheForTests } = await import('@/lib/env')
const { resetHypConfigCacheForTests } = await import('@/services/hyp')
resetEnvCacheForTests()
resetHypConfigCacheForTests()

const { confirmHypPaymentReturn } = await import('@/services/hyp-return-confirmation')
const { verifyHypRedirect } = await import('@/services/hyp')
const { maskHypSecretsInQuery } = await import('@/services/hyp/logging')
const { REGISTRATION_REQUESTS_COLLECTION, ORDERS_COLLECTION, PAYMENTS_COLLECTION } = await import('@/lib/constants')
const { getPayload } = await import('payload')
const { default: payloadConfig } = await import('@/payload.config')

function maskTxn(id: string | null | undefined): string | null {
  if (!id) return null
  const s = String(id)
  if (s.length <= 4) return '****'
  return `${s.slice(0, 2)}***${s.slice(-2)}`
}

async function snapshot(payload: Awaited<ReturnType<typeof getPayload>>, regId: number) {
  const reg = await payload.findByID({
    collection: REGISTRATION_REQUESTS_COLLECTION,
    id: regId,
    depth: 0,
    overrideAccess: true,
  })
  const orders = await payload.find({
    collection: ORDERS_COLLECTION,
    where: { registrationRequest: { equals: regId } },
    limit: 5,
    depth: 1,
    overrideAccess: true,
  })
  const order = orders.docs[0]
  let payment = null
  if (order) {
    const pays = await payload.find({
      collection: PAYMENTS_COLLECTION,
      where: { order: { equals: order.id } },
      sort: '-createdAt',
      limit: 5,
      overrideAccess: true,
    })
    payment = pays.docs[0] ?? null
  }
  return {
    registrationStatus: reg.status,
    orderReference: order?.orderReference ?? null,
    orderPaymentStatus: order?.paymentStatus ?? null,
    orderFulfillmentStatus: order?.fulfillmentStatus ?? null,
    paymentId: payment?.id ?? null,
    paymentStatus: payment?.status ?? null,
    paymentVerificationStatus: payment?.verificationStatus ?? null,
    providerTransactionReference: payment?.providerTransactionReference ?? null,
    amountMinor: payment?.amountMinor ?? order?.totalMinor ?? null,
    currency: payment?.currency ?? order?.currency ?? null,
  }
}

const payload = await getPayload({ config: payloadConfig })
const regRows = await payload.find({
  collection: REGISTRATION_REQUESTS_COLLECTION,
  where: { requestReference: { equals: requestRef } },
  limit: 1,
  overrideAccess: true,
})
const reg = regRows.docs[0]
if (!reg) {
  console.error(JSON.stringify({ error: 'registration_not_found', requestRef }))
  process.exit(1)
}

const before = await snapshot(payload, reg.id)
const report: Record<string, unknown> = {
  requestReference: requestRef,
  before,
  verifyAttempted: false,
  settlementApplied: false,
  after: null,
  sideEffects: [] as string[],
}

if (!redirectQuery) {
  report.blocker =
    'Missing Hyp success redirect query (Id, Sign, Amount, Coin, Order, CCode). VERIFY cannot run without the exact redirect string from Hyp — not the hosted payment-link URL stored on the request.'
  report.localPaymentAttempt = {
    paymentId: before.paymentId,
    orderReference: before.orderReference,
    amountMinor: before.amountMinor,
    currency: before.currency,
    providerTransactionReference: before.providerTransactionReference
      ? maskTxn(before.providerTransactionReference)
      : null,
  }
  console.log(JSON.stringify(report, null, 2))
  process.exit(2)
}

report.verifyAttempted = true
report.redirectQueryMasked = maskHypSecretsInQuery(redirectQuery.replace(/^\?/, ''))

const verifyOnly = await verifyHypRedirect(redirectQuery.replace(/^\?/, ''))
report.hypVerify = {
  outcome: verifyOnly.outcome,
  verified: verifyOnly.verified,
  ccode: verifyOnly.ccode,
  rawPreview: verifyOnly.raw.slice(0, 120),
}

if (verifyOnly.outcome !== 'paid' || !verifyOnly.verified) {
  report.blocker = 'Hyp VERIFY did not confirm a paid transaction for this redirect query.'
  report.after = await snapshot(payload, reg.id)
  console.log(JSON.stringify(report, null, 2))
  process.exit(3)
}

const confirm = await confirmHypPaymentReturn(payload, redirectQuery.replace(/^\?/, ''))
report.confirmHypPaymentReturn = {
  ok: confirm.ok,
  paid: confirm.paid,
  code: confirm.code,
  orderReference: confirm.orderReference,
  hypTransactionIdMasked: maskTxn(confirm.hypTransactionId),
}

if (confirm.paid) {
  report.settlementApplied = true
  report.sideEffects = [
    'confirmHypPaymentReturn (verify + settlement + registration fulfillment + commerce fulfillment hooks)',
  ]
}

report.after = await snapshot(payload, reg.id)
console.log(JSON.stringify(report, null, 2))