/**
 * Match a Hyp merchant txn Id to a Seham order: VERIFY first, then confirmHypPaymentReturn on success.
 *
 * Usage (run with production secrets):
 *   vercel env run --environment production -- npx tsx scripts/ops/production-reconcile-hyp-txn.mts \\
 *     SEA-20261226-A9081008A4 537051496 2.9 1
 *
 * Coin: 1=ILS, 2=USD, 3=EUR
 */
import { execSync } from 'node:child_process'

const orderRef = process.argv[2]?.trim()
const txnId = process.argv[3]?.trim()
const amountMajor = process.argv[4]?.trim() ?? '2.9'
const coin = process.argv[5]?.trim() ?? '1'

if (!orderRef || !txnId) {
  console.error(
    'Usage: production-reconcile-hyp-txn.mts <order_reference> <hyp_txn_id> [amount_major] [coin]',
  )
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
if (!dbUrl) throw new Error('No production DATABASE_URL')
process.env.SEHAM_OPS_DATABASE_URL = dbUrl
process.env.DATABASE_URL = dbUrl
process.env.DATABASE_URI = dbUrl
process.env.APP_ENV = 'production'
process.env.SEHAM_DEPLOYMENT_MODE = 'production'
process.env.PAYMENT_PROVIDER = process.env.PAYMENT_PROVIDER ?? 'hyp'
delete process.env.VERCEL_ENV

const { resetEnvCacheForTests } = await import('@/lib/env')
const { resetHypConfigCacheForTests } = await import('@/services/hyp')
resetEnvCacheForTests()
resetHypConfigCacheForTests()

const { verifyHypRedirect } = await import('@/services/hyp')
const { maskHypSecretsInQuery } = await import('@/services/hyp/logging')
const { confirmHypPaymentReturn } = await import('@/services/hyp-return-confirmation')
const { REGISTRATION_REQUESTS_COLLECTION, ORDERS_COLLECTION, PAYMENTS_COLLECTION } = await import(
  '@/lib/constants'
)
const { getPayload } = await import('payload')
const { default: payloadConfig } = await import('@/payload.config')

function maskTxn(id: string): string {
  if (id.length <= 4) return '****'
  return `${id.slice(0, 3)}***${id.slice(-3)}`
}

async function snapshot(payload: Awaited<ReturnType<typeof getPayload>>, orderReference: string) {
  const orders = await payload.find({
    collection: ORDERS_COLLECTION,
    where: { orderReference: { equals: orderReference } },
    limit: 1,
    depth: 1,
    overrideAccess: true,
  })
  const order = orders.docs[0]
  const regId =
    order?.registrationRequest != null
      ? typeof order.registrationRequest === 'object'
        ? order.registrationRequest.id
        : order.registrationRequest
      : null
  let reg = null
  if (regId) {
    reg = await payload.findByID({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      id: regId,
      depth: 0,
      overrideAccess: true,
    })
  }
  const pays = order
    ? await payload.find({
        collection: PAYMENTS_COLLECTION,
        where: { order: { equals: order.id } },
        sort: '-createdAt',
        limit: 1,
        overrideAccess: true,
      })
    : { docs: [] }
  const pay = pays.docs[0]
  return {
    requestReference: reg?.requestReference ?? null,
    registrationStatus: reg?.status ?? null,
    orderPaymentStatus: order?.paymentStatus ?? null,
    fulfillmentStatus: order?.fulfillmentStatus ?? null,
    paymentStatus: pay?.status ?? null,
    paymentVerificationStatus: pay?.verificationStatus ?? null,
    providerTransactionReference: pay?.providerTransactionReference
      ? maskTxn(pay.providerTransactionReference)
      : null,
    totalMinor: order?.totalMinor ?? null,
    currency: order?.currency ?? null,
  }
}

const candidateQueries = [
  `Id=${txnId}&CCode=0&Amount=${amountMajor}&Coin=${coin}&Order=${orderRef}&Fild1=${orderRef}`,
  `Id=${txnId}&CCode=0&Amount=${amountMajor}&Coin=${coin}&Order=${orderRef}&Fild1=${orderRef}&Fild2=eslamhuhu1%40gmail.com&Fild3=full`,
  `Id=${txnId}&CCode=0&Amount=${amountMajor}&Coin=${coin}&Order=${orderRef}`,
]

const payload = await getPayload({ config: payloadConfig })
const before = await snapshot(payload, orderRef)

const report: Record<string, unknown> = {
  orderReference: orderRef,
  hypTxnIdMasked: maskTxn(txnId),
  amountMajor,
  coin,
  before,
  verifyAttempts: [] as Array<Record<string, unknown>>,
  matchedQuery: null as string | null,
  settlement: null as Record<string, unknown> | null,
  after: null as unknown,
}

let matchedRaw: string | null = null
for (const raw of candidateQueries) {
  const verify = await verifyHypRedirect(raw)
  report.verifyAttempts.push({
    queryMasked: maskHypSecretsInQuery(raw),
    outcome: verify.outcome,
    verified: verify.verified,
    ccode: verify.ccode,
    rawPreview: verify.raw.slice(0, 80),
  })
  if (verify.outcome === 'paid' && verify.verified) {
    matchedRaw = raw
    report.matchedQuery = maskHypSecretsInQuery(raw)
    break
  }
}

if (!matchedRaw) {
  report.blocker =
    'Hyp VERIFY did not return paid for txn/order/amount candidates (missing success-redirect Sign or wrong parameter order). Production unchanged — no confirmHypPaymentReturn call.'
  report.after = await snapshot(payload, orderRef)
  console.log(JSON.stringify(report, null, 2))
  process.exit(4)
}

const confirm = await confirmHypPaymentReturn(payload, matchedRaw)
report.settlement = {
  ok: confirm.ok,
  paid: confirm.paid,
  code: confirm.code,
  hypTransactionIdMasked: confirm.hypTransactionId ? maskTxn(confirm.hypTransactionId) : null,
}
report.after = await snapshot(payload, orderRef)

const outbox = await payload.find({
  collection: 'notification_outbox',
  where: {
    or: [
      { eventReference: { equals: orderRef } },
      { eventReference: { equals: String(report.after && (report.after as { requestReference?: string }).requestReference) } },
    ],
  },
  limit: 20,
  overrideAccess: true,
})
report.notificationOutbox = outbox.docs.map((row) => ({
  id: row.id,
  eventReference: row.eventReference,
  notificationType: row.notificationType,
  status: row.status,
}))
report.enrollmentCheckNote =
  'Registration studio_service orders must not create new course enrollments; verify separately if needed.'

console.log(JSON.stringify(report, null, 2))