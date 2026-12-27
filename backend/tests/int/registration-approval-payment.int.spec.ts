// @vitest-environment node
import config from '@/payload.config'
import {
  NOTIFICATION_OUTBOX_COLLECTION,
  ORDERS_COLLECTION,
  PAYMENTS_COLLECTION,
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
import { issueRegistrationPayment } from '@/services/registration-payment'
import { attachHostedCheckoutToOrder } from '@/services/checkout-hosted-payment'
import { resetHypConfigCacheForTests } from '@/services/hyp'
import { STUDENTS_COLLECTION } from '@/lib/constants'
import { fulfillRegistrationRequestAfterOrderPaid } from '@/services/registration-fulfillment'
import { SERVICE_OFFERINGS_COLLECTION } from '@/lib/constants'
import * as checkoutHosted from '@/services/checkout-hosted-payment'
import { renderNotificationEmail } from '@/email/templates/registry'
import * as whatsappModule from '@/services/whatsapp-registration-payment'
import { hypAmountMatchesMinor } from '@/services/hyp/currency'
import { BACHATA_LADY_STYLE_IN_PERSON_SERVICE_SLUG } from '@/lib/registration-package-catalog'
import { vi, beforeAll, describe, expect, it } from 'vitest'

let payload: Payload
let staffUserId: number
const offeringSlug = `reg-flow-${Date.now()}`
const inPersonOfferingSlug = `reg-inperson-${Date.now()}`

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

  await payload.create({
    collection: SERVICE_OFFERINGS_COLLECTION,
    data: {
      slug: inPersonOfferingSlug,
      kind: 'in_person_course',
      status: 'published',
      title: 'In-person promo approval',
      audienceEligibility: 'all',
      pricingMode: 'quote_required',
      sortOrder: 2,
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

    it('approve creates one order and enqueues payment_link email (no WhatsApp)', async () => {
    vi.spyOn(checkoutHosted, 'attachHostedCheckoutToOrder').mockResolvedValue({
      checkoutUrl: 'https://pay.hyp.co.il/p/?Order=MOCK-APPROVAL',
      paymentId: 1,
    } as Awaited<ReturnType<typeof checkoutHosted.attachHostedCheckoutToOrder>>)
    const waSpy = vi.spyOn(whatsappModule, 'deliverRegistrationPaymentWhatsApp')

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
      finalPriceIls: 250,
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
    expect(waSpy).not.toHaveBeenCalled()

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
    const emailSummary = paymentLinkEmails[0]?.payloadSummary as { paymentUrl?: string } | null
    const paymentUrl = emailSummary?.paymentUrl ?? ''
    expect(paymentUrl).toMatch(/^https:\/\/www\.sehamlatino\.co\/pay\/[a-f0-9]{64}$/)
    const rendered = renderNotificationEmail(
      'registration_payment_link',
      'en',
      emailSummary ?? {},
      { allowedOrigins: ['https://www.sehamlatino.co'] },
    )
    expect(rendered.ok).toBe(true)
    if (rendered.ok) {
      expect(rendered.email.html).toContain(`href="${paymentUrl}"`)
      expect(rendered.email.text).toContain(paymentUrl)
    }

    const orders = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { registrationRequest: { equals: requestId } },
      overrideAccess: true,
    })
    expect(orders.totalDocs).toBe(1)

    await expect(
      approveRegistrationRequest(payload, requestId, staffUserId, {
        finalPriceIls: 250,
        currency: 'ILS',
        locale: 'ar',
      }),
    ).rejects.toThrow()
  })

  it('issueRegistrationPayment attaches checkout when order has linked student (no attach mock)', async () => {
    vi.restoreAllMocks()
    process.env.PAYMENT_PROVIDER = 'hyp'
    process.env.HYP_PAYMENTS_ENABLED = 'true'
    process.env.HYP_TERMINAL_ID = '0010012345'
    process.env.HYP_API_KEY = 'test-key'
    process.env.HYP_API_PASSP = 'test-pass'
    resetHypConfigCacheForTests()

    vi.spyOn(whatsappModule, 'deliverRegistrationPaymentWhatsApp').mockResolvedValue({
      status: 'sent',
      messageId: 'wamid.linked',
    })

    const email = normalizeEmail(`linked-stu-${Date.now()}@example.test`)
    await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        email,
        firstName: 'Existing',
        lastName: 'Student',
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })

    const submitted = await submitRegistrationRequest(payload, {
      serviceKind: 'studio_offering',
      serviceSlug: offeringSlug,
      fullName: 'Linked Student Reg',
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
    expect(row.docs[0]?.linkedStudent).toBeTruthy()

    await payload.update({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      id: requestId,
      data: {
        status: 'accepted',
        approvalSnapshot: {
          finalPriceMinor: 18_000,
          currency: 'ILS',
          approvedAt: new Date().toISOString(),
          approvedBy: staffUserId,
        },
      },
      overrideAccess: true,
    })

    await expect(
      issueRegistrationPayment(payload, requestId, {
        finalPriceMinor: 18_000,
        currency: 'ILS',
        locale: 'ar',
        hypFetch: mockHypFetch(),
      }),
    ).resolves.toMatchObject({ checkoutUrl: expect.stringMatching(/hyp|pay\./) })

    const orders = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { registrationRequest: { equals: requestId } },
      overrideAccess: true,
    })
    expect(orders.totalDocs).toBe(1)
    expect(orders.docs[0]?.student).toBeTruthy()
  })

  it('rejects attaching another students order to guest checkout', async () => {
    vi.restoreAllMocks()
    process.env.PAYMENT_PROVIDER = 'hyp'
    process.env.HYP_PAYMENTS_ENABLED = 'true'
    process.env.HYP_TERMINAL_ID = '0010012345'
    process.env.HYP_API_KEY = 'test-key'
    process.env.HYP_API_PASSP = 'test-pass'
    resetHypConfigCacheForTests()

    const buyer = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        email: normalizeEmail(`buyer-${Date.now()}@example.test`),
        firstName: 'Buyer',
        lastName: 'One',
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const other = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        email: normalizeEmail(`other-${Date.now()}@example.test`),
        firstName: 'Other',
        lastName: 'Two',
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })

    const email = normalizeEmail(`iso-${Date.now()}@example.test`)
    const submitted = await submitRegistrationRequest(payload, {
      serviceKind: 'studio_offering',
      serviceSlug: offeringSlug,
      fullName: 'Isolation',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      location: 'Haifa',
      gender: 'female',
      preferredLocale: 'ar',
    })
    const requestId = (
      await payload.find({
        collection: REGISTRATION_REQUESTS_COLLECTION,
        where: { requestReference: { equals: submitted.requestReference } },
        limit: 1,
        overrideAccess: true,
      })
    ).docs[0]!.id

    await payload.update({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      id: requestId,
      data: {
        status: 'accepted',
        linkedStudent: other.id,
        approvalSnapshot: {
          finalPriceMinor: 18_000,
          currency: 'ILS',
          approvedAt: new Date().toISOString(),
          approvedBy: staffUserId,
        },
      },
      overrideAccess: true,
    })

    const payment = await issueRegistrationPayment(payload, requestId, {
      finalPriceMinor: 18_000,
      currency: 'ILS',
      locale: 'ar',
      hypFetch: mockHypFetch(),
    })

    await expect(
      attachHostedCheckoutToOrder(
        payload,
        buyer,
        {
          orderReference: payment.orderReference,
          orderStatus: 'pending',
          paymentStatus: 'unpaid',
          fulfillmentStatus: 'unfulfilled',
          currency: 'ILS',
          totalMinor: payment.totalMinor,
          expiresAt: new Date().toISOString(),
          paymentProvider: 'hyp',
          checkoutAvailable: true,
        },
        { hypFetch: mockHypFetch() },
      ),
    ).rejects.toMatchObject({ code: 'forbidden' })
  })

  it('resumes payment issuance when approval stopped at accepted', async () => {
    vi.spyOn(checkoutHosted, 'attachHostedCheckoutToOrder').mockResolvedValue({
      checkoutUrl: 'https://pay.hyp.co.il/p/?Order=MOCK-RESUME',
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
          finalPriceMinor: 25_000,
          currency: 'ILS',
          approvedAt: new Date().toISOString(),
          approvedBy: staffUserId,
        },
      },
      overrideAccess: true,
    })

    await approveRegistrationRequest(payload, requestId, staffUserId, {
      finalPriceIls: 250,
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
      checkoutUrl: 'https://pay.hyp.co.il/p/?Order=MOCK-REISSUE',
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
      finalPriceIls: 180,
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

  it('stores LATINO5VIP on registration submit for pricing at approval', async () => {
    const submitted = await submitRegistrationRequest(payload, {
      serviceKind: 'studio_offering',
      serviceSlug: offeringSlug,
      fullName: 'Promo Stored',
      email: normalizeEmail(`promo-reg-${Date.now()}@example.test`),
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
    expect(row.docs[0]?.promoCode).toBe(LATINO5VIP_PROMO_CODE)
  })

  it('approves LATINO5VIP catalog package at 99% off (Hyp 2.90 ILS) and sends one payment email', async () => {
    vi.restoreAllMocks()
    process.env.PAYMENT_PROVIDER = 'hyp'
    process.env.HYP_PAYMENTS_ENABLED = 'true'
    process.env.HYP_TERMINAL_ID = '0010012345'
    process.env.HYP_API_KEY = 'test-key'
    process.env.HYP_API_PASSP = 'test-pass'
    resetHypConfigCacheForTests()

    const hypFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => 'action=pay&signature=mock&Amount=2.9',
    } as Response)
    vi.stubGlobal('fetch', hypFetch)
    vi.spyOn(whatsappModule, 'deliverRegistrationPaymentWhatsApp').mockResolvedValue({
      status: 'sent',
      messageId: 'wamid.promo',
    })

    const email = normalizeEmail(`latino5vip-appr-${Date.now()}@example.test`)
    const submitted = await submitRegistrationRequest(payload, {
      serviceKind: 'studio_offering',
      serviceSlug: BACHATA_LADY_STYLE_IN_PERSON_SERVICE_SLUG,
      packageSlug: 'in-person-private-single',
      fullName: 'LATINO5VIP Approve',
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
    await transitionRegistrationRequest(payload, requestId, staffUserId, 'under_review')

    await approveRegistrationRequest(payload, requestId, staffUserId, {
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
    expect(after.approvalSnapshot?.finalPriceMinor).toBe(290_00)

    const orders = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { registrationRequest: { equals: requestId } },
      overrideAccess: true,
    })
    expect(orders.totalDocs).toBe(1)
    const order = orders.docs[0]!
    expect(order.subtotalMinor).toBe(290_00)
    expect(order.discountMinor).toBe(28_710)
    expect(order.totalMinor).toBe(290)
    expect(hypFetch).toHaveBeenCalled()
    expect(hypAmountMatchesMinor('2.9', 290)).toBe(true)

    const payments = await payload.find({
      collection: PAYMENTS_COLLECTION,
      where: { order: { equals: order.id } },
      overrideAccess: true,
    })
    expect(payments.docs[0]?.amountMinor).toBe(290)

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
    expect(paymentEmails.length).toBe(1)
  })

  it('resumeAccepted reuses orphan promo order after partial approval failure', async () => {
    vi.spyOn(checkoutHosted, 'attachHostedCheckoutToOrder').mockResolvedValue({
      checkoutUrl: 'https://pay.hyp.co.il/p/?Order=MOCK-PROMO-RESUME',
      paymentId: 88,
    } as Awaited<ReturnType<typeof checkoutHosted.attachHostedCheckoutToOrder>>)

    const email = normalizeEmail(`promo-resume-${Date.now()}@example.test`)
    const submitted = await submitRegistrationRequest(payload, {
      serviceKind: 'studio_offering',
      serviceSlug: BACHATA_LADY_STYLE_IN_PERSON_SERVICE_SLUG,
      packageSlug: 'in-person-private-single',
      fullName: 'Promo Resume',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      location: 'Haifa',
      gender: 'female',
      preferredLocale: 'ar',
      promoCode: LATINO5VIP_PROMO_CODE,
    })
    const requestId = (
      await payload.find({
        collection: REGISTRATION_REQUESTS_COLLECTION,
        where: { requestReference: { equals: submitted.requestReference } },
        limit: 1,
        overrideAccess: true,
      })
    ).docs[0]!.id

    const orderRef = `SEA-PROMO-ORPHAN-${Date.now()}`
    await payload.create({
      collection: ORDERS_COLLECTION,
      data: {
        orderReference: orderRef,
        orderStatus: 'pending',
        paymentStatus: 'unpaid',
        fulfillmentStatus: 'unfulfilled',
        currency: 'ILS',
        subtotalMinor: 290_00,
        discountMinor: 28_710,
        taxMinor: 0,
        totalMinor: 290,
        registrationRequest: requestId,
        pricingSnapshot: {
          promoCode: LATINO5VIP_PROMO_CODE,
          discountMinor: 28_710,
          amountMinor: 290_00,
        },
        items: [
          {
            productType: 'studio_service',
            titleSnapshot: 'Orphan promo',
            slugSnapshot: inPersonOfferingSlug,
            quantity: 1,
            unitPriceMinor: 290_00,
            currency: 'ILS',
            lineTotalMinor: 290_00,
          },
        ],
      },
      overrideAccess: true,
    })

    await payload.update({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      id: requestId,
      data: {
        status: 'accepted',
        linkedOrder: null,
        paymentLinkUrl: null,
        approvalSnapshot: {
          finalPriceMinor: 290_00,
          currency: 'ILS',
          approvedAt: new Date().toISOString(),
          approvedBy: staffUserId,
        },
      },
      overrideAccess: true,
    })

    const ordersBefore = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { registrationRequest: { equals: requestId } },
      overrideAccess: true,
    })
    expect(ordersBefore.totalDocs).toBe(1)

    await approveRegistrationRequest(payload, requestId, staffUserId, {
      currency: 'ILS',
      locale: 'ar',
    })

    const ordersAfter = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { registrationRequest: { equals: requestId } },
      overrideAccess: true,
    })
    expect(ordersAfter.totalDocs).toBe(1)
    expect(ordersAfter.docs[0]?.orderReference).toBe(orderRef)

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
    expect(paymentEmails.length).toBe(1)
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
