/**
 * Read-only: assert registration order integrity for a promo-linked order (post-fix smoke).
 * Usage: npx tsx scripts/ops/production-verify-promo-order-integrity.mts REG-20261226-990EA9D773
 */
import { execSync } from 'node:child_process'

const ref = process.argv[2] ?? 'REG-20261226-990EA9D773'

process.env.APP_ENV = process.env.APP_ENV ?? 'production'
const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!
process.env.DATABASE_URL = line

const { default: config } = await import('@/payload.config')
const { assertRegistrationOrderPaymentIntegrity } = await import('@/lib/registration-order-pricing')
const { ORDERS_COLLECTION, REGISTRATION_REQUESTS_COLLECTION } = await import('@/lib/constants')
const { getPayload } = await import('payload')

const payload = await getPayload({ config })
const rows = await payload.find({
  collection: REGISTRATION_REQUESTS_COLLECTION,
  where: { requestReference: { equals: ref } },
  limit: 1,
  overrideAccess: true,
})
const doc = rows.docs[0]
if (!doc) {
  console.error('Request not found:', ref)
  process.exit(1)
}

const orders = await payload.find({
  collection: ORDERS_COLLECTION,
  where: { registrationRequest: { equals: doc.id } },
  limit: 5,
  overrideAccess: true,
})
const order = orders.docs[0]
if (!order) {
  console.error('No order for request', doc.id)
  process.exit(1)
}

await assertRegistrationOrderPaymentIntegrity(payload, order, 'ar')
console.log(
  JSON.stringify(
    {
      ok: true,
      requestReference: ref,
      requestStatus: doc.status,
      orderReference: order.orderReference,
      subtotalMinor: order.subtotalMinor,
      discountMinor: order.discountMinor,
      totalMinor: order.totalMinor,
    },
    null,
    2,
  ),
)