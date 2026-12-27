import { execSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const orderRef = process.argv[2]?.trim()
if (!orderRef) {
  console.error('Usage: production-repair-invoice-email-outbox.mts <order_reference>')
  process.exit(1)
}

const prodOrigin = 'https://www.sehamlatino.co'

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const dbUrl = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!.trim()
delete process.env.DATABASE_URL
delete process.env.DATABASE_URI
delete process.env.SEHAM_OPS_DATABASE_URL
process.env.SEHAM_OPS_DATABASE_URL = dbUrl
process.env.DATABASE_URL = dbUrl
process.env.DATABASE_URI = dbUrl
process.env.APP_ENV = 'production'
process.env.SEHAM_DEPLOYMENT_MODE = 'production'
process.env.SERVER_URL = prodOrigin
process.env.FRONTEND_URL = prodOrigin
process.env.EMAIL_PROVIDER = process.env.EMAIL_PROVIDER || 'resend'
process.env.EMAIL_FROM =
  process.env.EMAIL_FROM?.trim() || 'Seham Latino <seham@sehamlatino.co>'

const { config: loadEnv } = await import('dotenv')
const backendRoot = path.dirname(fileURLToPath(import.meta.url)) + '/../..'
loadEnv({ path: backendRoot + '/.env' })

const { resetEnvCacheForTests } = await import('@/lib/env')
resetEnvCacheForTests()
process.env.SERVER_URL = prodOrigin
process.env.FRONTEND_URL = prodOrigin
resetEnvCacheForTests()

const { getPayload } = await import('payload')
const { default: payloadConfig } = await import('@/payload.config')
const { enqueueInvoiceEmail } = await import('@/services/commerce-order-notifications')
const { ORDERS_COLLECTION, COMMERCE_INVOICES_COLLECTION, REGISTRATION_REQUESTS_COLLECTION } = await import(
  '@/lib/constants',
)
const { parseSelectedPackageFromNotes } = await import('@/lib/registration-email-payload')

const payload = await getPayload({ config: payloadConfig })
const orders = await payload.find({
  collection: ORDERS_COLLECTION,
  where: { orderReference: { equals: orderRef } },
  limit: 1,
  overrideAccess: true,
})
const order = orders.docs[0]
if (!order) {
  console.error(JSON.stringify({ ok: false, reason: 'order_not_found' }))
  process.exit(1)
}
if (order.paymentStatus !== 'paid') {
  console.error(JSON.stringify({ ok: false, reason: 'order_not_paid' }))
  process.exit(1)
}

const inv = await payload.find({
  collection: COMMERCE_INVOICES_COLLECTION,
  where: { order: { equals: order.id } },
  limit: 1,
  overrideAccess: true,
})
const invoice = inv.docs[0]
if (!invoice?.accessToken) {
  console.error(JSON.stringify({ ok: false, reason: 'no_invoice' }))
  process.exit(1)
}

const snap = order.customerSnapshot as {
  email?: string
  firstName?: string
  lastName?: string
  checkoutLocale?: string
} | null
const email = snap?.email?.trim().toLowerCase()
if (!email) {
  console.error(JSON.stringify({ ok: false, reason: 'no_email' }))
  process.exit(1)
}

const invoiceUrl = `${prodOrigin}/api/academy/v1/invoices/${encodeURIComponent(invoice.accessToken)}?download=pdf`
const locale = snap?.checkoutLocale === 'en' ? 'en' : 'ar'
let registrationExtras: Record<string, unknown> = {}
const regId =
  typeof order.registrationRequest === 'object' && order.registrationRequest
    ? order.registrationRequest.id
    : order.registrationRequest
if (regId) {
  const regDoc = await payload.findByID({
    collection: REGISTRATION_REQUESTS_COLLECTION,
    id: regId,
    depth: 0,
    overrideAccess: true,
  })
  if (regDoc) {
    const serviceSnap = regDoc.serviceSnapshot as { title?: string } | null
    const pkg = parseSelectedPackageFromNotes(regDoc.customerNotes)
    registrationExtras = {
      isRegistrationOrder: true,
      registrationRequestReference: regDoc.requestReference,
      productTitle: order.items?.[0]?.titleSnapshot ?? serviceSnap?.title,
      packageLabel: pkg.packageLabel,
    }
  }
}

const payloadSummary = {
  customerName: [snap?.firstName, snap?.lastName].filter(Boolean).join(' ').trim() || email,
  orderReference: orderRef,
  invoiceUrl,
  invoiceNumber: invoice.invoiceNumber,
  amountMinor: typeof order.totalMinor === 'number' ? order.totalMinor : undefined,
  currency: order.currency,
  issuedAt: invoice.issuedAt,
  ...registrationExtras,
}

await enqueueInvoiceEmail(payload, {
  orderReference: orderRef,
  recipient: email,
  locale,
  customerName: payloadSummary.customerName as string,
  invoiceUrl,
  invoiceNumber: invoice.invoiceNumber,
  amountMinor: typeof order.totalMinor === 'number' ? order.totalMinor : undefined,
  currency: order.currency as 'ILS' | 'USD' | 'EUR',
  issuedAt: invoice.issuedAt,
  ...registrationExtras,
})

const { NOTIFICATION_OUTBOX_COLLECTION } = await import('@/lib/constants')
const outbox = await payload.find({
  collection: NOTIFICATION_OUTBOX_COLLECTION,
  where: { eventReference: { equals: `invoice_email:${orderRef}` } },
  limit: 1,
  overrideAccess: true,
})
const row = outbox.docs[0]
if (row && row.status !== 'sent') {
  try {
    await payload.update({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      id: row.id,
      data: {
        status: 'queued',
        recipient: email,
        locale,
        payloadSummary,
        attemptCount: 0,
        failureReason: '',
        nextAttemptAt: new Date().toISOString(),
        providerReference: '',
      },
      overrideAccess: true,
    })
  } catch (err) {
    console.error(
      JSON.stringify({
        ok: false,
        reason: 'outbox_requeue_failed',
        message: err instanceof Error ? err.message : 'unknown',
      }),
    )
    process.exit(1)
  }
}

const verify = await payload.findByID({
  collection: NOTIFICATION_OUTBOX_COLLECTION,
  id: row?.id ?? 0,
  overrideAccess: true,
})

process.env.SERVER_URL = prodOrigin
process.env.FRONTEND_URL = prodOrigin
resetEnvCacheForTests()

const { getEnv } = await import('@/lib/env')
const { normalizeSafePublicUrl } = await import('@/lib/safe-public-url')
const env = getEnv()
const urlCheck = normalizeSafePublicUrl(invoiceUrl, [env.FRONTEND_URL, env.SERVER_URL])

const { runNotificationWorker } = await import('@/services/notification-worker')
const worker = await runNotificationWorker(payload, { limit: 10 })

const after = await payload.findByID({
  collection: NOTIFICATION_OUTBOX_COLLECTION,
  id: row?.id ?? 0,
  overrideAccess: true,
})

console.log(
  JSON.stringify({
    ok: true,
    orderReference: orderRef,
    invoiceNumber: invoice.invoiceNumber,
    outboxStatusBefore: verify?.status ?? null,
    outboxStatusAfter: after?.status ?? null,
    providerReference: after?.providerReference ?? null,
    sentAt: after?.sentAt ?? null,
    worker,
    serverOrigin: env.SERVER_URL,
    frontendOrigin: env.FRONTEND_URL,
    invoiceUrlAccepted: Boolean(urlCheck),
  }),
)