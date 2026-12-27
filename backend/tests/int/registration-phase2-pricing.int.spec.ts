// @vitest-environment node
import config from '@/payload.config'
import {
  ORDERS_COLLECTION,
  REGISTRATION_REQUESTS_COLLECTION,
  SERVICE_OFFERINGS_COLLECTION,
} from '@/lib/constants'
import { formatMinorAmount } from '@/academy-os/lib/format'
import { normalizeEmail } from '@/lib/normalize-email'
import { assertRegistrationOrderPaymentIntegrity } from '@/lib/registration-order-pricing'
import {
  BACHATA_LADY_STYLE_IN_PERSON_SERVICE_SLUG,
  resolveRegistrationPackageSlug,
} from '@/lib/registration-package-catalog'
import { formatMinorForEmail } from '@/email/format-money'
import {
  approveRegistrationRequest,
  submitRegistrationRequest,
  transitionRegistrationRequest,
} from '@/services/registration-requests'
import * as checkoutHosted from '@/services/checkout-hosted-payment'
import { hypAmountMatchesMinor } from '@/services/hyp/currency'
import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it, vi } from 'vitest'

let payload: Payload
let staffUserId: number

const inPersonSlug = `bachata-in-person-${Date.now()}`

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  const staff = await payload.find({ collection: 'users', limit: 1, overrideAccess: true })
  staffUserId = staff.docs[0]!.id
  await payload.create({
    collection: SERVICE_OFFERINGS_COLLECTION,
    data: {
      slug: inPersonSlug,
      kind: 'in_person_course',
      status: 'published',
      title: 'In-person Phase2',
      audienceEligibility: 'all',
      pricingMode: 'quote_required',
      sortOrder: 1,
    },
    locale: 'ar',
    overrideAccess: true,
  })
})

describe('Phase 2 registration pricing', () => {
  it('staff 290 ILS → 29000 agorot → display ₪290 → Hyp Amount 290', async () => {
    vi.spyOn(checkoutHosted, 'attachHostedCheckoutToOrder').mockResolvedValue({
      checkoutUrl: 'https://pay.hyp.co.il/p/?Order=MOCK-290',
      paymentId: 1,
    } as Awaited<ReturnType<typeof checkoutHosted.attachHostedCheckoutToOrder>>)

    const email = normalizeEmail(`p2-staff-290-${Date.now()}@example.test`)
    const submitted = await submitRegistrationRequest(payload, {
      serviceKind: 'studio_offering',
      serviceSlug: inPersonSlug,
      fullName: 'Staff 290',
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
      finalPriceIls: 290,
      currency: 'ILS',
      locale: 'ar',
    })

    const orders = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { registrationRequest: { equals: requestId } },
      overrideAccess: true,
    })
    const order = orders.docs[0]!
    expect(order.totalMinor).toBe(290_00)
    expect(formatMinorAmount(290_00, 'ILS', 'en-IL')).toContain('290')
    expect(formatMinorForEmail(290_00, 'ILS', 'ar')).toMatch(/290/)
    expect(hypAmountMatchesMinor('290', 290_00)).toBe(true)
    await assertRegistrationOrderPaymentIntegrity(payload, order)
  })

  it('in-person-private-single sets catalog price without staff entry', async () => {
    vi.spyOn(checkoutHosted, 'attachHostedCheckoutToOrder').mockResolvedValue({
      checkoutUrl: 'https://pay.hyp.co.il/p/?Order=MOCK-PKG',
      paymentId: 2,
    } as Awaited<ReturnType<typeof checkoutHosted.attachHostedCheckoutToOrder>>)

    const email = normalizeEmail(`p2-inperson-${Date.now()}@example.test`)
    const submitted = await submitRegistrationRequest(payload, {
      serviceKind: 'studio_offering',
      serviceSlug: BACHATA_LADY_STYLE_IN_PERSON_SERVICE_SLUG,
      packageSlug: 'in-person-private-single',
      fullName: 'In person single',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234568',
      location: 'Haifa',
      gender: 'female',
      preferredLocale: 'ar',
      customerNotes: 'الرزمة المختارة: الدرس الخاص الواحد [in-person-private-single]',
    })
    const doc = await payload.find({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      where: { requestReference: { equals: submitted.requestReference } },
      limit: 1,
      overrideAccess: true,
    })
    const requestId = doc.docs[0]!.id
    expect(resolveRegistrationPackageSlug(doc.docs[0]!)).toBe('lady-style-single')
    await transitionRegistrationRequest(payload, requestId, staffUserId, 'under_review')
    await approveRegistrationRequest(payload, requestId, staffUserId, {
      currency: 'ILS',
      locale: 'ar',
    })
    const orders = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { registrationRequest: { equals: requestId } },
      overrideAccess: true,
    })
    expect(orders.docs[0]!.totalMinor).toBe(290_00)
  })

  it('resumeAccepted ignores bad legacy approval snapshot when catalog package applies', async () => {
    vi.spyOn(checkoutHosted, 'attachHostedCheckoutToOrder').mockResolvedValue({
      checkoutUrl: 'https://pay.hyp.co.il/p/?Order=MOCK-RESUME',
      paymentId: 3,
    } as Awaited<ReturnType<typeof checkoutHosted.attachHostedCheckoutToOrder>>)

    const email = normalizeEmail(`p2-resume-${Date.now()}@example.test`)
    const submitted = await submitRegistrationRequest(payload, {
      serviceKind: 'studio_offering',
      serviceSlug: BACHATA_LADY_STYLE_IN_PERSON_SERVICE_SLUG,
      packageSlug: 'in-person-private-single',
      fullName: 'Resume',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234569',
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
        approvalSnapshot: {
          finalPriceMinor: 290,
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

    const orders = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { registrationRequest: { equals: requestId } },
      overrideAccess: true,
    })
    expect(orders.docs[0]!.totalMinor).toBe(290_00)
  })
})
