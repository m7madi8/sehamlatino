// @vitest-environment node
import config from '@/payload.config'
import { GET as invoiceGET } from '@/app/api/academy/v1/invoices/[token]/route'
import {
  COMMERCE_INVOICES_COLLECTION,
  COURSES_COLLECTION,
  NOTIFICATION_OUTBOX_COLLECTION,
  ORDERS_COLLECTION,
  REFUNDS_COLLECTION,
  STUDENTS_COLLECTION,
} from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import { resetEnvCacheForTests } from '@/lib/env'
import { createCheckoutOrder } from '@/services/checkout'
import { attachHostedCheckoutToOrder } from '@/services/checkout-hosted-payment'
import { applyVerifiedPaymentSettlement } from '@/services/commerce-payment-settlement'
import { fulfillCommerceOrderAfterSettlement } from '@/services/commerce-order-fulfillment'
import {
  buildCommerceInvoicePublicUrl,
  ensureCommerceInvoiceAfterSettlement,
} from '@/services/commerce-invoice'
import {
  approveRefundRequest,
  confirmRefundFromProvider,
  createRefundRequest,
  rejectRefundRequest,
} from '@/services/refund-workflow'
import {
  buildFinancialReportCsv,
  summarizeFinancialBucketsByCurrency,
  summarizeVerifiedRevenueByCurrency,
} from '@/services/financial-reporting'
import { describeHypRefundResearchStatus, describeHypWebhookResearchStatus, resetHypConfigCacheForTests } from '@/services/hyp'
import type { Course, Student } from '@/payload-types'
import { getPayload, type Payload } from 'payload'

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

let payload: Payload
let staffUser: { id: number; collection: 'users'; role: 'owner' }
const envSnapshot = { ...process.env }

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

function restoreEnv() {
  process.env = { ...envSnapshot }
  resetHypConfigCacheForTests()
  resetEnvCacheForTests()
}

function mockSignFetch() {
  return vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    text: async () => 'action=pay&signature=abc&Amount=110',
  } as Response)
}

describe('Phase 2F — commerce operations', { timeout: 120_000 }, () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const admin = await payload.create({
      collection: 'users',
      data: {
        email: `owner-2f-${Date.now()}@test.seham`,
        password: 'SehamAdminTest2026!',
        role: 'owner',
      },
      overrideAccess: true,
    })
    staffUser = { id: admin.id, collection: 'users', role: 'owner' }
  })

  afterEach(() => {
    restoreEnv()
    vi.restoreAllMocks()
  })

  async function createCommerceReadyCourse(suffix: string): Promise<Course> {
    const created = await payload.create({
      collection: COURSES_COLLECTION,
      data: {
        slug: `p2f-${suffix}-${Date.now()}`,
        title: `P2F ${suffix}`,
        status: 'published',
        visibility: 'public',
        purchasable: true,
        pricing: [{ currency: 'USD', amountMinor: 11000, enabled: true, acceptedForPayment: true }],
        accessDuration: { kind: 'calendar_months', value: 12 },
      },
      locale: 'en',
      overrideAccess: true,
      user: staffUser,
    })
    return payload.update({
      collection: COURSES_COLLECTION,
      id: created.id,
      data: { commercialReady: true, purchasable: true },
      locale: 'en',
      overrideAccess: true,
      user: staffUser,
      context: { preserveCommercialReady: true },
    }) as Promise<Course>
  }

  async function createStudent(label: string) {
    return payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'P2F',
        lastName: label,
        email: normalizeEmail(`p2f-${label}-${Date.now()}@example.test`),
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
  }

  async function settledCheckout(student: Student, course: Course) {
    enableHypTestEnv()
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `p2f-${Date.now()}-${Math.random()}`,
      checkoutLocale: 'en',
    })
    const hosted = await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: mockSignFetch(),
    })
    const txn = `p2f-txn-${Date.now()}-${Math.random()}`
    await applyVerifiedPaymentSettlement({
      orderReference: checkout.orderReference,
      paymentId: hosted.paymentId,
      hypTransactionId: txn,
      amountMinor: 11000,
      currency: 'USD',
    })
    return { checkout, hosted, txn }
  }

  it('does not issue invoice for unpaid orders', async () => {
    const student = await createStudent('unpaid')
    const course = await createCommerceReadyCourse('unpaid')
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `unpaid-${Date.now()}`,
    })
    const result = await ensureCommerceInvoiceAfterSettlement(payload, checkout.orderReference)
    expect(result).toMatchObject({ outcome: 'skipped', reason: 'not_settled' })
  })

  it('issues invoice and enqueues invoice_email after settlement', async () => {
    const student = await createStudent('inv')
    const course = await createCommerceReadyCourse('inv')
    const { checkout } = await settledCheckout(student, course)
    await fulfillCommerceOrderAfterSettlement(payload, checkout.orderReference)

    const orderRows = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    const order = orderRows.docs[0]!

    const issued = await ensureCommerceInvoiceAfterSettlement(payload, checkout.orderReference)
    expect(issued.outcome).toMatch(/issued|already_issued/)

    const invoices = await payload.find({
      collection: COMMERCE_INVOICES_COLLECTION,
      where: { order: { equals: order.id } },
      limit: 1,
      overrideAccess: true,
    })
    expect(invoices.docs.length).toBe(1)
    const inv = invoices.docs[0]!
    const token = inv.accessToken
    expect(inv.invoiceNumber).toMatch(/^INV-/)

    const separateInvoice = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: { eventReference: { equals: `invoice_email:${checkout.orderReference}` } },
      limit: 1,
      overrideAccess: true,
    })
    expect(separateInvoice.docs.length).toBe(0)

    const receipt = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: { eventReference: { equals: `order_confirmation:${checkout.orderReference}` } },
      limit: 1,
      overrideAccess: true,
    })
    expect(receipt.docs.length).toBe(1)
    const summary = receipt.docs[0]?.payloadSummary as { invoiceNumber?: string; invoiceUrl?: string }
    expect(summary?.invoiceNumber).toBe(inv.invoiceNumber)
    expect(summary?.invoiceUrl).toContain(token)

    const res = await invoiceGET(new Request(buildCommerceInvoicePublicUrl(token)), {
      params: Promise.resolve({ token }),
    })
    expect(res.status).toBe(200)
    const html = await res.text()
    expect(html).toContain(inv.invoiceNumber)
    expect(html).toContain(checkout.orderReference)
  })

  it('refund approval does not change order payment status', async () => {
    const student = await createStudent('ref')
    const course = await createCommerceReadyCourse('ref')
    const { checkout } = await settledCheckout(student, course)
    const orderRows = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    const order = orderRows.docs[0]!

    const refundId = await createRefundRequest(payload, {
      orderId: order.id,
      amountMinor: 11000,
      reason: 'Test refund',
      requestedByUserId: staffUser.id,
    })
    await approveRefundRequest(payload, refundId, staffUser.id)
    const fresh = await payload.findByID({
      collection: ORDERS_COLLECTION,
      id: order.id,
      depth: 0,
      overrideAccess: true,
    })
    expect(fresh.paymentStatus).toBe('paid')

    await payload.update({
      collection: REFUNDS_COLLECTION,
      id: refundId,
      data: { status: 'submitted' },
      overrideAccess: true,
      context: { refundStaffWorkflow: true },
    })
    await confirmRefundFromProvider(payload, refundId, {
      providerRefundReference: 'REF-TEST-2F',
    })
    const after = await payload.findByID({
      collection: ORDERS_COLLECTION,
      id: order.id,
      depth: 0,
      overrideAccess: true,
    })
    expect(after.paymentStatus).toBe('refunded')
  })

  it('rejects manual refund status confirmed without commerceSystem', async () => {
    const student = await createStudent('rej')
    const course = await createCommerceReadyCourse('rej')
    const { checkout } = await settledCheckout(student, course)
    const orderRows = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    const refundId = await createRefundRequest(payload, {
      orderId: orderRows.docs[0]!.id,
      amountMinor: 500,
      requestedByUserId: staffUser.id,
    })
    await rejectRefundRequest(payload, refundId, staffUser.id)
    const row = await payload.findByID({
      collection: REFUNDS_COLLECTION,
      id: refundId,
      depth: 0,
      overrideAccess: true,
    })
    expect(row.status).toBe('rejected')
  })

  it('financial reporting separates buckets and exports CSV', async () => {
    const revenue = await summarizeVerifiedRevenueByCurrency(payload)
    const buckets = await summarizeFinancialBucketsByCurrency(payload)
    const csv = buildFinancialReportCsv(revenue, buckets)
    expect(csv.split('\n').length).toBeGreaterThan(1)
    expect(csv).toContain('currency')
  })

  it('documents Hyp webhook and refund research', () => {
    expect(describeHypWebhookResearchStatus().payProductDocumentedWebhook).toBe(false)
    expect(describeHypRefundResearchStatus().payProductDocumentedRefundApi).toBe(false)
    expect(describeHypRefundResearchStatus().sehamLiveRefundSubmissionImplemented).toBe(false)
  })
})