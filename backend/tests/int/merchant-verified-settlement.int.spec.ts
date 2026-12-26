// @vitest-environment node
import config from '@/payload.config'
import {
  COURSES_COLLECTION,
  ENROLLMENTS_COLLECTION,
  ORDERS_COLLECTION,
  PAYMENTS_COLLECTION,
  REGISTRATION_REQUESTS_COLLECTION,
  STUDENTS_COLLECTION,
} from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import { createCheckoutOrder } from '@/services/checkout'
import { attachHostedCheckoutToOrder } from '@/services/checkout-hosted-payment'
import { applyMerchantVerifiedHypSettlement } from '@/services/merchant-verified-hyp-settlement'
import { isSettlementComplete } from '@/services/commerce-payment-state'
import { submitRegistrationRequest } from '@/services/registration-requests'
import { resetEnvCacheForTests } from '@/lib/env'
import { resetHypConfigCacheForTests } from '@/services/hyp'
import { SERVICE_OFFERINGS_COLLECTION } from '@/lib/constants'
import { getPayload, type Payload } from 'payload'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

const offeringSlug = `mv-settle-${Date.now()}`

let payload: Payload
let staffUserId: number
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

describe('merchant-verified Hyp settlement', { timeout: 120_000 }, () => {
  beforeAll(async () => {
    enableHypTestEnv()
    payload = await getPayload({ config: await config })
    const users = await payload.find({ collection: 'users', limit: 1, overrideAccess: true })
    staffUserId = users.docs[0]?.id ?? 0
    if (!staffUserId) throw new Error('staff user required')
    await payload.create({
      collection: SERVICE_OFFERINGS_COLLECTION,
      data: {
        slug: offeringSlug,
        kind: 'in_person_course',
        status: 'published',
        title: 'MV settlement offering',
        audienceEligibility: 'all',
        pricingMode: 'quote_required',
        sortOrder: 1,
      },
      locale: 'ar',
      overrideAccess: true,
    })
  })

  afterEach(() => {
    restoreEnv()
    vi.restoreAllMocks()
  })

  it('settles studio_service registration without course enrollment; idempotent on txn', async () => {
    enableHypTestEnv()
    const orderRef = `SEA-MV-${Date.now()}`
    const txnId = `9${Date.now()}`.slice(0, 9)

    const submitted = await submitRegistrationRequest(payload, {
      serviceKind: 'studio_offering',
      serviceSlug: offeringSlug,
      fullName: 'Test Merchant Verify',
      email: `mv-${Date.now()}@example.test`,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      location: 'Ramallah',
      gender: 'female',
      preferredLocale: 'en',
    })
    const reg = await payload.find({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      where: { requestReference: { equals: submitted.requestReference } },
      limit: 1,
      overrideAccess: true,
    })
    const regId = reg.docs[0]!.id
    await payload.update({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      id: regId,
      data: { status: 'payment_pending' },
      overrideAccess: true,
    })

    const order = await payload.create({
      collection: ORDERS_COLLECTION,
      data: {
        orderReference: orderRef,
        orderStatus: 'pending',
        paymentStatus: 'unpaid',
        fulfillmentStatus: 'unfulfilled',
        currency: 'ILS',
        subtotalMinor: 290,
        discountMinor: 0,
        taxMinor: 0,
        totalMinor: 290,
        registrationRequest: regId,
        items: [
          {
            productType: 'studio_service',
            titleSnapshot: 'In-person test',
            slugSnapshot: 'bachata-lady-style-in-person',
            quantity: 1,
            unitPriceMinor: 290,
            currency: 'ILS',
            lineTotalMinor: 290,
          },
        ],
      },
      overrideAccess: true,
    })

    await payload.create({
      collection: PAYMENTS_COLLECTION,
      data: {
        order: order.id,
        provider: 'hyp',
        currency: 'ILS',
        amountMinor: 290,
        status: 'initiated',
        verificationStatus: 'unverified',
        providerSessionReference: orderRef,
      },
      overrideAccess: true,
      context: { commerceSystem: true },
    })

    const enrollBefore = await payload.find({
      collection: ENROLLMENTS_COLLECTION,
      limit: 1,
      overrideAccess: true,
    })
    const enrollCountBefore = enrollBefore.totalDocs

    const first = await applyMerchantVerifiedHypSettlement(payload, {
      orderReference: orderRef,
      hypTransactionId: txnId,
      portalAmountMinor: 290,
      portalCurrency: 'ILS',
      portalApprovedAtIso: new Date().toISOString(),
      terminalMasof: '0010012345',
      auditReason: 'Portal shows approved txn matching order ref and ILS 2.90',
      evidenceSummary: 'Hyp portal txn approved, Order matches, no redirect received',
      actorAdminId: staffUserId,
    })
    expect(first.ok).toBe(true)
    if (first.ok) expect(first.alreadyComplete).toBe(false)

    const orderAfter = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: orderRef } },
      limit: 1,
      overrideAccess: true,
    })
    expect(orderAfter.docs[0]?.paymentStatus).toBe('paid')

    const pays = await payload.find({
      collection: PAYMENTS_COLLECTION,
      where: { order: { equals: order.id } },
      limit: 1,
      overrideAccess: true,
    })
    expect(pays.docs[0]?.verificationStatus).toBe('merchant_verified')
    expect(pays.docs[0]?.providerTransactionReference).toBe(txnId)
    expect(
      isSettlementComplete({
        orderPaymentStatus: 'paid',
        paymentVerificationStatus: 'merchant_verified',
      }),
    ).toBe(true)

    const regAfter = await payload.findByID({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      id: regId,
      overrideAccess: true,
    })
    expect(regAfter.status).toBe('paid')

    const enrollAfter = await payload.find({
      collection: ENROLLMENTS_COLLECTION,
      limit: 50,
      overrideAccess: true,
    })
    expect(enrollAfter.totalDocs).toBe(enrollCountBefore)

    const second = await applyMerchantVerifiedHypSettlement(payload, {
      orderReference: orderRef,
      hypTransactionId: txnId,
      portalAmountMinor: 290,
      portalCurrency: 'ILS',
      portalApprovedAtIso: new Date().toISOString(),
      terminalMasof: '0010012345',
      auditReason: 'Idempotent retry',
      evidenceSummary: 'Same txn',
      actorAdminId: staffUserId,
    })
    expect(second.ok).toBe(true)
    if (second.ok) expect(second.alreadyComplete).toBe(true)
  })

  it('merchant-verifies erroneous decline on recorded course (failed row + stored txn)', async () => {
    enableHypTestEnv()
    const createdCourse = await payload.create({
      collection: COURSES_COLLECTION,
      data: {
        slug: `mv-course-${Date.now()}`,
        title: 'MV course',
        status: 'published',
        visibility: 'public',
        purchasable: true,
        pricing: [{ currency: 'ILS', amountMinor: 335, enabled: true, acceptedForPayment: true }],
        accessDuration: { kind: 'calendar_months', value: 12 },
      },
      locale: 'en',
      overrideAccess: true,
    })
    const course = await payload.update({
      collection: COURSES_COLLECTION,
      id: createdCourse.id,
      data: { commercialReady: true, purchasable: true },
      locale: 'en',
      overrideAccess: true,
      context: { preserveCommercialReady: true },
    })
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'MV',
        lastName: 'Course',
        email: normalizeEmail(`mv-course-${Date.now()}@example.test`),
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'ILS',
      idempotencyKey: `mv-course-${Date.now()}`,
    })
    const hosted = await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => 'action=pay&signature=abc',
      } as Response),
    })
    const txnId = `537${String(Date.now()).padStart(9, '0').slice(-6)}`
    await payload.update({
      collection: PAYMENTS_COLLECTION,
      id: hosted.paymentId,
      data: {
        status: 'failed',
        verificationStatus: 'failed',
        providerTransactionReference: txnId,
      },
      overrideAccess: true,
      context: { commerceSystem: true },
    })
    const orderRow = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    await payload.update({
      collection: ORDERS_COLLECTION,
      id: orderRow.docs[0]!.id,
      data: { paymentStatus: 'failed' },
      overrideAccess: true,
      context: { commerceSystem: true },
    })

    const result = await applyMerchantVerifiedHypSettlement(payload, {
      orderReference: checkout.orderReference,
      hypTransactionId: txnId,
      portalAmountMinor: 335,
      portalCurrency: 'ILS',
      portalApprovedAtIso: '2026-12-26T17:19:00.000Z',
      terminalMasof: '0010012345',
      auditReason: 'CURRENCY_MISMATCH false decline; portal shows approved ILS 3.35',
      evidenceSummary: 'Hyp portal txn 537*** approved; Order SEA-* Fild1 match',
      actorAdminId: staffUserId,
    })
    expect(result.ok).toBe(true)

    const enrollments = await payload.count({
      collection: ENROLLMENTS_COLLECTION,
      where: {
        and: [
          { student: { equals: student.id } },
          { course: { equals: course.id } },
        ],
      },
      overrideAccess: true,
    })
    expect(enrollments.totalDocs).toBe(1)
  })
})