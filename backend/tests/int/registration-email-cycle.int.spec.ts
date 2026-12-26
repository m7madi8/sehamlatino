// @vitest-environment node
import config from '@/payload.config'
import {
  NOTIFICATION_OUTBOX_COLLECTION,
  COMMERCE_INVOICES_COLLECTION,
  ORDERS_COLLECTION,
  PAYMENTS_COLLECTION,
  REGISTRATION_REQUESTS_COLLECTION,
  SERVICE_OFFERINGS_COLLECTION,
} from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import { registrationNotificationEventReference } from '@/services/registration-notifications'
import {
  approveRegistrationRequest,
  submitRegistrationRequest,
  transitionRegistrationRequest,
} from '@/services/registration-requests'
import * as checkoutHosted from '@/services/checkout-hosted-payment'
import { applyVerifiedPaymentSettlement } from '@/services/commerce-payment-settlement'
import { fulfillCommerceOrderAfterSettlement } from '@/services/commerce-order-fulfillment'
import { resetEnvCacheForTests } from '@/lib/env'
import { resetHypConfigCacheForTests } from '@/services/hyp'
import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it, vi } from 'vitest'

let payload: Payload
let staffUserId: number
const offeringSlug = `reg-email-${Date.now()}`

describe('registration email cycle', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const staff = await payload.find({
      collection: 'users',
      limit: 1,
      overrideAccess: true,
    })
    staffUserId = staff.docs[0]!.id
    await payload.create({
      collection: SERVICE_OFFERINGS_COLLECTION,
      data: {
        slug: offeringSlug,
        kind: 'self_development',
        status: 'published',
        title: 'Email cycle test offering',
        audienceEligibility: 'all',
        pricingMode: 'quote_required',
        sortOrder: 1,
      },
      locale: 'ar',
      overrideAccess: true,
    })
  })

  it('submit and idempotent replay do not send an extra customer email', async () => {
    const email = normalizeEmail(`rcvd-${Date.now()}@example.test`)
    const idem = `idem-${Date.now()}`
    const submitted = await submitRegistrationRequest(payload, {
      serviceKind: 'studio_offering',
      serviceSlug: offeringSlug,
      fullName: 'Received Once',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      location: 'Haifa',
      gender: 'female',
      preferredLocale: 'ar',
      idempotencyKey: idem,
    })
    await submitRegistrationRequest(payload, {
      serviceKind: 'studio_offering',
      serviceSlug: offeringSlug,
      fullName: 'Received Once',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      location: 'Haifa',
      gender: 'female',
      preferredLocale: 'ar',
      idempotencyKey: idem,
    })

    const outbox = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: { notificationType: { equals: 'registration_request_received' } },
      limit: 200,
      overrideAccess: true,
    })
    const rows = outbox.docs.filter((r) => {
      const p = r.payloadSummary as { requestReference?: string } | null
      return p?.requestReference === submitted.requestReference
    })
    expect(rows).toHaveLength(0)
  })

  it('approve enqueues one approval email; second approve attempt does not enqueue another', async () => {
    vi.spyOn(checkoutHosted, 'attachHostedCheckoutToOrder').mockResolvedValue({
      checkoutUrl: 'https://pay.hyp.co.il/p/?Order=MOCK-DUP',
      paymentId: 1,
    } as Awaited<ReturnType<typeof checkoutHosted.attachHostedCheckoutToOrder>>)

    const email = normalizeEmail(`appr-dup-${Date.now()}@example.test`)
    const submitted = await submitRegistrationRequest(payload, {
      serviceKind: 'studio_offering',
      serviceSlug: offeringSlug,
      fullName: 'Approve Dup',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      location: 'Haifa',
      gender: 'female',
      preferredLocale: 'ar',
    })
    const row = await payload.find({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      where: { requestReference: { equals: submitted.requestReference } },
      limit: 1,
      overrideAccess: true,
    })
    const requestId = row.docs[0]!.id
    await transitionRegistrationRequest(payload, requestId, staffUserId, 'under_review')
    await approveRegistrationRequest(payload, requestId, staffUserId, {
      finalPriceIls: 180,
      currency: 'ILS',
      locale: 'ar',
    })

    await expect(
      approveRegistrationRequest(payload, requestId, staffUserId, {
        finalPriceIls: 180,
        currency: 'ILS',
        locale: 'ar',
      }),
    ).rejects.toThrow()

    const outbox = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: { notificationType: { equals: 'registration_payment_link' } },
      limit: 200,
      overrideAccess: true,
    })
    const paymentEmails = outbox.docs.filter((r) => {
      const p = r.payloadSummary as { requestReference?: string } | null
      return p?.requestReference === submitted.requestReference
    })
    expect(paymentEmails).toHaveLength(1)
    expect(paymentEmails[0]?.eventReference).toBe(
      registrationNotificationEventReference('payment_link', submitted.requestReference, 'initial'),
    )
    const summary = paymentEmails[0]?.payloadSummary as {
      paymentUrl?: string
      subtotalMinor?: number
    } | null
    expect(summary?.paymentUrl).toMatch(/^https:\/\/www\.sehamlatino\.co\/pay\/[a-f0-9]{64}$/)

    const receivedEvents = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: { eventReference: { equals: registrationNotificationEventReference('received', submitted.requestReference, 'initial') } },
      limit: 1,
      overrideAccess: true,
    })
    expect(receivedEvents.docs).toHaveLength(0)
  })

  it('sends exactly approval and settled invoice emails across duplicate fulfillment callbacks', async () => {
    vi.restoreAllMocks()
    const previousEnv = { ...process.env }
    process.env.PAYMENT_PROVIDER = 'hyp'
    process.env.APP_ENV = 'test'
    process.env.HYP_PAYMENTS_ENABLED = 'true'
    process.env.HYP_TERMINAL_ID = '0010012345'
    process.env.HYP_API_KEY = 'test-key'
    process.env.HYP_API_PASSP = 'test-pass'
    resetHypConfigCacheForTests()
    resetEnvCacheForTests()
    const originalFetch = globalThis.fetch
    globalThis.fetch = vi.fn(async () => new Response('action=pay&signature=test', { status: 200 })) as typeof fetch

    try {
      const email = normalizeEmail(`two-emails-${Date.now()}@example.test`)
      const submitted = await submitRegistrationRequest(payload, {
        serviceKind: 'studio_offering',
        serviceSlug: offeringSlug,
        fullName: 'Two Email Journey',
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
        finalPriceIls: 180,
        currency: 'ILS',
        locale: 'en',
      })

      const orders = await payload.find({
        collection: ORDERS_COLLECTION,
        where: { registrationRequest: { equals: requestId } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      const order = orders.docs[0]!
      const payments = await payload.find({
        collection: PAYMENTS_COLLECTION,
        where: { order: { equals: order.id } },
        sort: '-createdAt',
        limit: 1,
        overrideAccess: true,
      })
      const payment = payments.docs[0]!
      expect(payment.status).toBe('initiated')

      const settlement = {
        orderReference: order.orderReference,
        paymentId: payment.id,
        hypTransactionId: `hyp-reg-${Date.now()}`,
        amountMinor: order.totalMinor,
        currency: 'ILS',
      }
      await applyVerifiedPaymentSettlement(settlement)
      await expect(applyVerifiedPaymentSettlement(settlement)).resolves.toMatchObject({ outcome: 'already_complete' })
      await fulfillCommerceOrderAfterSettlement(payload, order.orderReference)
      await fulfillCommerceOrderAfterSettlement(payload, order.orderReference)

      const customerEmails = await payload.find({
        collection: NOTIFICATION_OUTBOX_COLLECTION,
        where: {
          or: [
            { eventReference: { equals: registrationNotificationEventReference('payment_link', submitted.requestReference, 'initial') } },
            { eventReference: { equals: `invoice_email:${order.orderReference}` } },
            { eventReference: { equals: registrationNotificationEventReference('received', submitted.requestReference, 'initial') } },
          ],
        },
        limit: 10,
        overrideAccess: true,
      })
      expect(customerEmails.docs.map((row) => row.notificationType).sort()).toEqual([
        'invoice_email',
        'registration_payment_link',
      ])
      expect(customerEmails.totalDocs).toBe(2)

      const invoiceEmails = customerEmails.docs.filter((row) => row.notificationType === 'invoice_email')
      expect(invoiceEmails).toHaveLength(1)
      const invoice = await payload.find({
        collection: COMMERCE_INVOICES_COLLECTION,
        where: { order: { equals: order.id } },
        limit: 1,
        overrideAccess: true,
      })
      expect(invoice.docs).toHaveLength(1)
      const invoiceSummary = invoiceEmails[0]!.payloadSummary as { invoiceNumber?: string; invoiceUrl?: string }
      expect(invoiceSummary.invoiceNumber).toBe(invoice.docs[0]!.invoiceNumber)
      expect(invoiceSummary.invoiceUrl).toContain('?download=pdf')
    } finally {
      globalThis.fetch = originalFetch
      process.env = previousEnv
      resetHypConfigCacheForTests()
      resetEnvCacheForTests()
    }
  })
})
