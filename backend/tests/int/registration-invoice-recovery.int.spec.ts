// @vitest-environment node
import config from '@/payload.config'
import {
  COMMERCE_INVOICES_COLLECTION,
  NOTIFICATION_OUTBOX_COLLECTION,
  ORDERS_COLLECTION,
  PAYMENTS_COLLECTION,
  REGISTRATION_REQUESTS_COLLECTION,
} from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import { resetEnvCacheForTests } from '@/lib/env'
import { resetHypConfigCacheForTests } from '@/services/hyp'
import { applyVerifiedPaymentSettlement } from '@/services/commerce-payment-settlement'
import {
  ensureRegistrationOrderPostPaymentArtifacts,
  fulfillCommerceOrderAfterSettlement,
  retryCommerceOrderFulfillment,
} from '@/services/commerce-order-fulfillment'
import { reconcileRegistrationSettlementInvoices } from '@/services/notification-reconciliation'
import {
  approveRegistrationRequest,
  submitRegistrationRequest,
  transitionRegistrationRequest,
} from '@/services/registration-requests'
import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it, vi } from 'vitest'

let payload: Payload
let staffUserId: number
const privateLessonSlug = `reg-pl-invoice-${Date.now()}`

function enableHypTestEnv() {
  process.env.PAYMENT_PROVIDER = 'hyp'
  process.env.APP_ENV = 'test'
  process.env.HYP_PAYMENTS_ENABLED = 'true'
  process.env.HYP_TERMINAL_ID = '0010012345'
  process.env.HYP_API_KEY = 'test-key'
  process.env.HYP_API_PASSP = 'test-pass'
  resetHypConfigCacheForTests()
  resetEnvCacheForTests()
}

async function paidPrivateLessonOrder() {
  enableHypTestEnv()
  const email = normalizeEmail(`pl-inv-${Date.now()}@example.test`)
  const submitted = await submitRegistrationRequest(payload, {
    serviceKind: 'private_lesson_offering',
    serviceSlug: privateLessonSlug,
    fullName: 'Private Lesson Invoice',
    email,
    whatsappCountryCode: '+972',
    whatsappNationalNumber: '501234567',
    location: 'Haifa',
    gender: 'female',
    preferredLocale: 'en',
  })
  const requestRows = await payload.find({
    collection: REGISTRATION_REQUESTS_COLLECTION,
    where: { requestReference: { equals: submitted.requestReference } },
    limit: 1,
    overrideAccess: true,
  })
  const requestId = requestRows.docs[0]!.id
  await transitionRegistrationRequest(payload, requestId, staffUserId, 'under_review')
  await approveRegistrationRequest(payload, requestId, staffUserId, {
    finalPriceIls: 220,
    currency: 'ILS',
    locale: 'en',
  })

  const orders = await payload.find({
    collection: ORDERS_COLLECTION,
    where: { registrationRequest: { equals: requestId } },
    limit: 1,
    overrideAccess: true,
  })
  const order = orders.docs[0]!
  expect(order.items?.[0]?.productType).toBe('private_lesson')

  const payments = await payload.find({
    collection: PAYMENTS_COLLECTION,
    where: { order: { equals: order.id } },
    sort: '-createdAt',
    limit: 1,
    overrideAccess: true,
  })
  const payment = payments.docs[0]!
  const settlement = {
    orderReference: order.orderReference,
    paymentId: payment.id,
    hypTransactionId: `hyp-pl-${Date.now()}`,
    amountMinor: order.totalMinor,
    currency: 'ILS',
  }
  await applyVerifiedPaymentSettlement(settlement)
  return order
}

describe('registration invoice recovery (private_lesson)', { timeout: 120_000 }, () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const staff = await payload.find({ collection: 'users', limit: 1, overrideAccess: true })
    staffUserId = staff.docs[0]!.id
    await payload.create({
      collection: 'private-lesson-offerings',
      data: {
        slug: privateLessonSlug,
        status: 'published',
        title: 'Private lesson invoice test',
        audienceEligibility: 'all',
        pricingMode: 'quote_required',
        sessionCount: 1,
      },
      locale: 'ar',
      overrideAccess: true,
    })
  })

  it('creates invoice and invoice_email after settlement fulfillment (unsupported_product path)', async () => {
    const previousEnv = { ...process.env }
    const originalFetch = globalThis.fetch
    globalThis.fetch = vi.fn(async () => new Response('action=pay&signature=test', { status: 200 })) as typeof fetch
    try {
    const order = await paidPrivateLessonOrder()
    const result = await fulfillCommerceOrderAfterSettlement(payload, order.orderReference)
    expect(result.outcome).toBe('skipped')
    if (result.outcome !== 'skipped') throw new Error('expected skipped')
    expect(result.reason).toBe('unsupported_product')

    const invoices = await payload.find({
      collection: COMMERCE_INVOICES_COLLECTION,
      where: { order: { equals: order.id } },
      limit: 5,
      overrideAccess: true,
    })
    expect(invoices.docs).toHaveLength(1)

    const outbox = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: { eventReference: { equals: `invoice_email:${order.orderReference}` } },
      limit: 5,
      overrideAccess: true,
    })
    expect(outbox.docs).toHaveLength(1)
    } finally {
      globalThis.fetch = originalFetch
      process.env = previousEnv
      resetHypConfigCacheForTests()
      resetEnvCacheForTests()
    }
  })

  it('recovery helpers are idempotent for already-paid fulfilled registration orders', async () => {
    const previousEnv = { ...process.env }
    const originalFetch = globalThis.fetch
    globalThis.fetch = vi.fn(async () => new Response('action=pay&signature=test', { status: 200 })) as typeof fetch
    try {
      const order = await paidPrivateLessonOrder()
      await fulfillCommerceOrderAfterSettlement(payload, order.orderReference)

      const retry = await retryCommerceOrderFulfillment(payload, order.orderReference)
      expect(retry.outcome).toBe('already_fulfilled')

      await ensureRegistrationOrderPostPaymentArtifacts(payload, order.orderReference)
      await ensureRegistrationOrderPostPaymentArtifacts(payload, order.orderReference)

      const invoices = await payload.find({
        collection: COMMERCE_INVOICES_COLLECTION,
        where: { order: { equals: order.id } },
        limit: 5,
        overrideAccess: true,
      })
      expect(invoices.docs).toHaveLength(1)

      const outbox = await payload.find({
        collection: NOTIFICATION_OUTBOX_COLLECTION,
        where: { eventReference: { equals: `invoice_email:${order.orderReference}` } },
        limit: 5,
        overrideAccess: true,
      })
      expect(outbox.docs).toHaveLength(1)

      const invoiceId = invoices.docs[0]!.id
      const outboxId = outbox.docs[0]!.id

      await reconcileRegistrationSettlementInvoices(payload, { limit: 5 })

      const invoicesAfter = await payload.find({
        collection: COMMERCE_INVOICES_COLLECTION,
        where: { order: { equals: order.id } },
        limit: 5,
        overrideAccess: true,
      })
      expect(invoicesAfter.docs).toHaveLength(1)
      expect(invoicesAfter.docs[0]!.id).toBe(invoiceId)

      const outboxAfter = await payload.find({
        collection: NOTIFICATION_OUTBOX_COLLECTION,
        where: { eventReference: { equals: `invoice_email:${order.orderReference}` } },
        limit: 5,
        overrideAccess: true,
      })
      expect(outboxAfter.docs).toHaveLength(1)
      expect(outboxAfter.docs[0]!.id).toBe(outboxId)
    } finally {
      globalThis.fetch = originalFetch
      process.env = previousEnv
      resetHypConfigCacheForTests()
      resetEnvCacheForTests()
    }
  })
})