/**
 * Merchant-portal settlement for any open Hyp order by order reference (course/gift/service).
 */
import { execSync } from 'node:child_process'

const orderRef = process.argv[2]?.trim()
const hypTxnId = process.argv[3]?.trim()

function argValue(flag: string): string | undefined {
  const i = process.argv.indexOf(flag)
  return i >= 0 ? process.argv[i + 1]?.trim() : undefined
}

const portalApprovedAt = argValue('--portal-approved-at')
const adminId = Number(argValue('--admin-id'))
const auditReason = argValue('--audit-reason')
const evidence = argValue('--evidence')

if (!orderRef || !hypTxnId || !portalApprovedAt || !adminId || !auditReason || !evidence) {
  console.error(
    'Usage: production-merchant-verify-order-hyp.mts <SEA-...> <hyp_txn_id> --portal-approved-at <iso> --admin-id <n> --audit-reason "..." --evidence "..."',
  )
  process.exit(1)
}

let dbUrl = process.env.DATABASE_URI?.trim() || process.env.DATABASE_URL?.trim() || ''
if (!dbUrl) {
  const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
    encoding: 'utf8',
    env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
  })
  dbUrl = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres')) ?? ''
}
process.env.SEHAM_OPS_DATABASE_URL = dbUrl
process.env.DATABASE_URL = dbUrl
process.env.DATABASE_URI = dbUrl
process.env.APP_ENV = 'production'
process.env.SEHAM_DEPLOYMENT_MODE = 'production'
delete process.env.VERCEL_ENV

const { resetEnvCacheForTests } = await import('@/lib/env')
const { resetHypConfigCacheForTests } = await import('@/services/hyp')
resetEnvCacheForTests()
resetHypConfigCacheForTests()

const { ORDERS_COLLECTION } = await import('@/lib/constants')
const { getHypPayConfig } = await import('@/services/hyp/config')
const { applyMerchantVerifiedHypSettlement } = await import('@/services/merchant-verified-hyp-settlement')
const { getPayload } = await import('payload')
const { default: payloadConfig } = await import('@/payload.config')

const payload = await getPayload({ config: payloadConfig })
const orders = await payload.find({
  collection: ORDERS_COLLECTION,
  where: { orderReference: { equals: orderRef } },
  limit: 1,
  overrideAccess: true,
})
const order = orders.docs[0]
if (!order) {
  console.error(JSON.stringify({ ok: false, code: 'ORDER_NOT_FOUND' }))
  process.exit(2)
}

const totalMinor = typeof order.totalMinor === 'number' ? order.totalMinor : Number(order.totalMinor)
const cfg = getHypPayConfig()

const result = await applyMerchantVerifiedHypSettlement(payload, {
  orderReference: order.orderReference,
  hypTransactionId: hypTxnId,
  portalAmountMinor: totalMinor,
  portalCurrency: String(order.currency),
  portalApprovedAtIso: portalApprovedAt,
  terminalMasof: cfg.masof,
  auditReason,
  evidenceSummary: evidence,
  actorAdminId: adminId,
})

console.log(JSON.stringify({ ...result, orderReference: order.orderReference }))
process.exit(result.ok ? 0 : 3)