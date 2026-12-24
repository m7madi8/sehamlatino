// @vitest-environment node
import config from '@/payload.config'
import {
  NOTIFICATION_OUTBOX_COLLECTION,
  ORDERS_COLLECTION,
  PROMO_CODES_COLLECTION,
  PROMO_REDEMPTIONS_COLLECTION,
  REGISTRATION_REQUESTS_COLLECTION,
} from '@/lib/constants'
import { LATINO5VIP_PROMO_CODE } from '@/lib/staff-test-promo'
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
  it('submit rejects invalid promo code before approval', async () => {
    const email = normalizeEmail(`promo-bad-${Date.now()}@example.test`)
    await expect(
      submitRegistrationRequest(payload, {
        serviceKind: 'studio_offering',
        serviceSlug: offeringSlug,
        fullName: 'Promo Bad',
        email,
        whatsappCountryCode: '+972',
        whatsappNationalNumber: '501234567',
        location: 'Haifa',
        gender: 'female',
        preferredLocale: 'ar',
        promoCode: 'NOT-A-REAL-CODE',
      }),
    ).rejects.toMatchObject({ code: 'promo_invalid' })
  })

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

    it('approve creates one order, enqueues payment_link email, WhatsApp mocked', async () => {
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
    expect(paymentLinkEmails.length).toBe(1)
    expect((paymentLinkEmails[0]?.payloadSummary as { paymentUrl?: string } | null)?.paymentUrl).toBeTruthy()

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

  it('resumes payment issuance when approval stopped at accepted', async () => {
    vi.spyOn(checkoutHosted, 'attachHostedCheckoutToOrder').mockResolvedValue({
      checkoutUrl: 'https://pay.hyp.test/session/resume',
      paymentId: 3,
    } as Awaited<ReturnType<typeof checkoutHosted.attachHostedCheckoutToOrder>>)
    vi.spyOn(whatsappModule, 'deliverRegistrationPaymentWhatsApp').mockResolvedValue({
      status: 'sent',
      messageId: 'wamid.test',
    })

    const email = normalizeEmail(`resume-${Date.now()}@example.test`)
    const submitted = await submitRegistrationRequest(payload, {
      serviceKind: 'studio_offering',
      serviceSlug: offeringSlug,
      fullName: 'Resume Test',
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
    await payload.update({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      id: requestId,
      data: {
        status: 'accepted',
        approvalSnapshot: {
          finalPriceMinor: 250_00,
          currency: 'ILS',
          approvedAt: new Date().toISOString(),
          approvedBy: staffUserId,
        },
      },
      overrideAccess: true,
    })

    await approveRegistrationRequest(payload, requestId, staffUserId, {
      currency: 'ILS',
      locale: 'ar',
    })

    const after = await payload.findByID({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      id: requestId,
      depth: 0,
      overrideAccess: true,
    })
    expect(after.status).toBe('payment_pending')
    expect(after.linkedOrder).toBeTruthy()
    const orders = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { registrationRequest: { equals: requestId } },
      overrideAccess: true,
    })
    expect(orders.totalDocs).toBe(1)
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

  it('approve applies stored promo on registration order (99% pattern)', async () => {
    const seeded = await payload.find({
      collection: PROMO_CODES_COLLECTION,
      where: { code: { equals: LATINO5VIP_PROMO_CODE } },
      limit: 1,
      overrideAccess: true,
    })
    if (seeded.totalDocs === 0) {
      await payload.create({
        collection: PROMO_CODES_COLLECTION,
        data: {
          code: LATINO5VIP_PROMO_CODE,
          courseSlug: '*',
          discountKind: 'percent_off',
          percentOff: 99,
          enabled: true,
          repeatablePerStudent: true,
          maxRedemptionsPerStudent: 999999,
          notes: 'test bootstrap',
        },
        overrideAccess: true,
      })
    }

    vi.spyOn(checkoutHosted, 'attachHostedCheckoutToOrder').mockResolvedValue({
      checkoutUrl: 'https://pay.hyp.test/session/promo',
      paymentId: 99,
    } as Awaited<ReturnType<typeof checkoutHosted.attachHostedCheckoutToOrder>>)
    const waSpy = vi
      .spyOn(whatsappModule, 'deliverRegistrationPaymentWhatsApp')
      .mockResolvedValue({ status: 'sent', messageId: 'wamid.promo' })

    const email = normalizeEmail(`promo-reg-${Date.now()}@example.test`)
    const submitted = await submitRegistrationRequest(payload, {
      serviceKind: 'studio_offering',
      serviceSlug: offeringSlug,
      fullName: 'Promo Reg',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      location: 'Haifa',
      gender: 'female',
      preferredLocale: 'ar',
      promoCode: LATINO5VIP_PROMO_CODE,
    })
    const row = await payload.find({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      where: { requestReference: { equals: submitted.requestReference } },
      limit: 1,
      overrideAccess: true,
    })
    const requestId = row.docs[0]!.id
    expect(row.docs[0]?.promoCode).toBe(LATINO5VIP_PROMO_CODE)
    await transitionRegistrationRequest(payload, requestId, staffUserId, 'under_review')
    await approveRegistrationRequest(payload, requestId, staffUserId, {
      finalPriceMinor: 335_00,
      currency: 'ILS',
      locale: 'ar',
    })

    const orders = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { registrationRequest: { equals: requestId } },
      overrideAccess: true,
    })
    expect(orders.totalDocs).toBe(1)
    const order = orders.docs[0]!
    expect(order.subtotalMinor).toBe(335_00)
    expect(order.discountMinor).toBe(331_65)
    expect(order.totalMinor).toBe(335)
    expect(waSpy.mock.calls.at(-1)?.[1]).toMatchObject({ amountMinor: 335 })

    const redemptions = await payload.find({
      collection: PROMO_REDEMPTIONS_COLLECTION,
      where: { order: { equals: order.id } },
      overrideAccess: true,
    })
    expect(redemptions.totalDocs).toBe(1)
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