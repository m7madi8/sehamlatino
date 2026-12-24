// @vitest-environment node
import config from '@/payload.config'
import { NOTIFICATION_OUTBOX_COLLECTION, ORDERS_COLLECTION, REGISTRATION_REQUESTS_COLLECTION } from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import { getPayload, type Payload } from 'payload'
import {
  approveRegistrationRequest,
  rejectRegistrationRequest,
  reissueRegistrationPaymentLink,
  submitRegistrationRequest,
  transitionRegistrationRequest,
} from '@/services/registration-requests'
import { fulfillRegistrationRequestAfterOrderPaid } from '@/services/registration-fulfillment'
import { SERVICE_OFFERINGS_COLLECTION } from '@/lib/constants'
import * as checkoutHosted from '@/services/checkout-hosted-payment'
import * as whatsappModule from '@/services/whatsapp-registration-payment'
import { vi, beforeAll, describe, expect, it } from 'vitest'

let payload: Payload
let staffUserId: number
const offeringSlug = `reg-flow-${Date.now()}`

function mockHypFetch() {
  return vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    text: async () => 'action=pay&signature=mock&Amount=100',
  } as Response)
}

function mockWhatsAppOk() {
  return vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ messages: [{ id: 'wamid.test' }] }),
  } as Response)
}

beforeAll(async () => {
  payload = await getPayload({ config })
  const staff = await payload.find({ collection: 'users', limit: 1, overrideAccess: true })
  staffUserId = staff.docs[0]?.id ?? 1

  await payload.create({
    collection: SERVICE_OFFERINGS_COLLECTION,
    data: {
      slug: offeringSlug,
      kind: 'self_development',
      status: 'published',
      title: 'Flow test offering',
      audienceEligibility: 'all',
      pricingMode: 'quote_required',
      sortOrder: 1,
    },
    locale: 'ar',
    overrideAccess: true,
  })
})

describe('registration approval → Hyp → WhatsApp (mocked)', () => {
  it('reject does not create orders', async () => {
    const email = normalizeEmail(`rej-${Date.now()}@example.test`)
    const { requestReference } = await submitRegistrationRequest(payload, {
      serviceKind: 'studio_offering',
      serviceSlug: offeringSlug,
      fullName: 'Reject Test',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      location: 'Haifa',
      gender: 'female',
      preferredLocale: 'ar',
    })
    const row = await payload.find({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      where: { requestReference: { equals: requestReference } },
      limit: 1,
      overrideAccess: true,
    })
    const id = row.docs[0]!.id
    await rejectRegistrationRequest(payload, id, staffUserId, {})
    const orders = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { registrationRequest: { equals: id } },
      overrideAccess: true,
    })
    expect(orders.totalDocs).toBe(0)
  })

  it('approve creates one order, no payment_link email, WhatsApp mocked', async () => {
    vi.spyOn(checkoutHosted, 'attachHostedCheckoutToOrder').mockResolvedValue({
      checkoutUrl: 'https://pay.hyp.test/session/mock',
      paymentId: 1,
    } as Awaited<ReturnType<typeof checkoutHosted.attachHostedCheckoutToOrder>>)
    const waSpy = vi
      .spyOn(whatsappModule, 'deliverRegistrationPaymentWhatsApp')
      .mockResolvedValue({ status: 'sent', messageId: 'wamid.test' })

    const email = normalizeEmail(`appr-${Date.now()}@example.test`)
    const submitted = await submitRegistrationRequest(payload, {
      serviceKind: 'studio_offering',
      serviceSlug: offeringSlug,
      fullName: 'Approve Test',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      location: 'Haifa',
      gender: 'female',
      preferredLocale: 'ar',
    })
    const doc = await payload.find({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      where: { requestReference: { equals: submitted.requestReference } },
      limit: 1,
      overrideAccess: true,
    })
    const requestId = doc.docs[0]!.id
    await transitionRegistrationRequest(payload, requestId, staffUserId, 'under_review')

    await approveRegistrationRequest(payload, requestId, staffUserId, {
      finalPriceMinor: 250_00,
      currency: 'ILS',
      locale: 'ar',
    })

    const after = await payload.findByID({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      id: requestId,
      depth: 1,
      overrideAccess: true,
    })
    expect(after.status).toBe('payment_pending')
    expect(after.linkedOrder).toBeTruthy()
    expect(waSpy).toHaveBeenCalled()

    const outbox = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: { notificationType: { equals: 'registration_payment_link' } },
      limit: 100,
      overrideAccess: true,
    })
    const paymentLinkEmails = outbox.docs.filter((row) => {
      const p = row.payloadSummary as { requestReference?: string } | null
      return p?.requestReference === submitted.requestReference
    })
    expect(paymentLinkEmails.length).toBe(0)

    const orders = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { registrationRequest: { equals: requestId } },
      overrideAccess: true,
    })
    expect(orders.totalDocs).toBe(1)

    await expect(
      approveRegistrationRequest(payload, requestId, staffUserId, {
        finalPriceMinor: 250_00,
        currency: 'ILS',
        locale: 'ar',
      }),
    ).rejects.toThrow()
  })

  it('reissue payment reuses order and does not duplicate', async () => {
    vi.spyOn(checkoutHosted, 'attachHostedCheckoutToOrder').mockResolvedValue({
      checkoutUrl: 'https://pay.hyp.test/session/reissue',
      paymentId: 2,
    } as Awaited<ReturnType<typeof checkoutHosted.attachHostedCheckoutToOrder>>)
    vi.spyOn(whatsappModule, 'deliverRegistrationPaymentWhatsApp').mockResolvedValue({
      status: 'sent',
      messageId: 'wamid.test',
    })

    const email = normalizeEmail(`reis-${Date.now()}@example.test`)
    const submitted = await submitRegistrationRequest(payload, {
      serviceKind: 'studio_offering',
      serviceSlug: offeringSlug,
      fullName: 'Reissue Test',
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
      finalPriceMinor: 180_00,
      currency: 'ILS',
      locale: 'ar',
    })

    const ordersBefore = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { registrationRequest: { equals: requestId } },
      overrideAccess: true,
    })
    await reissueRegistrationPaymentLink(payload, requestId, staffUserId, 'ar')
    const ordersAfter = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { registrationRequest: { equals: requestId } },
      overrideAccess: true,
    })
    expect(ordersAfter.totalDocs).toBe(ordersBefore.totalDocs)
  })

  it('fulfillment after paid sends confirmation WhatsApp once', async () => {
    const confirmSpy = vi
      .spyOn(whatsappModule, 'deliverRegistrationPaymentConfirmedWhatsApp')
      .mockResolvedValue({ status: 'sent', messageId: 'wamid.paid' })

    const email = normalizeEmail(`paid-${Date.now()}@example.test`)
    const submitted = await submitRegistrationRequest(payload, {
      serviceKind: 'studio_offering',
      serviceSlug: offeringSlug,
      fullName: 'Paid Test',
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
    await payload.update({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      id: requestId,
      data: { status: 'payment_pending' },
      overrideAccess: true,
    })

    const orderRef = `ORD-REGTEST-${Date.now()}`
    await payload.create({
      collection: ORDERS_COLLECTION,
      data: {
        orderReference: orderRef,
        orderStatus: 'confirmed',
        paymentStatus: 'paid',
        fulfillmentStatus: 'fulfilled',
        currency: 'ILS',
        subtotalMinor: 100_00,
        discountMinor: 0,
        taxMinor: 0,
        totalMinor: 100_00,
        registrationRequest: requestId,
        items: [
          {
            productType: 'studio_service',
            titleSnapshot: 'Test',
            slugSnapshot: offeringSlug,
            quantity: 1,
            unitPriceMinor: 100_00,
            currency: 'ILS',
            lineTotalMinor: 100_00,
          },
        ],
      },
      overrideAccess: true,
    })

    await fulfillRegistrationRequestAfterOrderPaid(payload, orderRef)
    await fulfillRegistrationRequestAfterOrderPaid(payload, orderRef)
    expect(confirmSpy).toHaveBeenCalledTimes(1)
  })
})