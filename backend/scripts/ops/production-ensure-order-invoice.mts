import { execSync } from 'node:child_process'

const orderRef = process.argv[2]?.trim()
if (!orderRef) {
  console.error('Usage: production-ensure-order-invoice.mts <order_reference>')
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

const { resetEnvCacheForTests } = await import('@/lib/env')
resetEnvCacheForTests()

const { getPayload } = await import('payload')
const { default: payloadConfig } = await import('@/payload.config')
const { ensureCommerceInvoiceAfterSettlement } = await import('@/services/commerce-invoice')

const payload = await getPayload({ config: payloadConfig })
const result = await ensureCommerceInvoiceAfterSettlement(payload, orderRef, { enqueueEmail: true })
console.log(JSON.stringify(result))