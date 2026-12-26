// @vitest-environment node
import { vi } from 'vitest'

vi.mock('@/lib/promo-system-guard', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/promo-system-guard')>()
  const { CommerceError } = await import('@/services/commerce-errors')
  const disabled = (locale: 'ar' | 'en' = 'ar') => {
    throw new CommerceError(actual.promoSystemDisabledMessage(locale), actual.PROMO_SYSTEM_DISABLED_CODE, 403)
  }
  return {
    ...actual,
    PROMO_CODES_GLOBALLY_DISABLED: true,
    promoCodesGloballyDisabled: () => true,
    rejectPromoCodeInputIfDisabled: (raw: string | undefined | null, locale: 'ar' | 'en' = 'ar') => {
      if (!String(raw ?? '').trim()) return
      disabled(locale)
    },
    assertPromoCodesAcceptingRegistration: disabled,
  }
})

import config from '@/payload.config'
import {
  ORDERS_COLLECTION,
  REGISTRATION_REQUESTS_COLLECTION,
  SERVICE_OFFERINGS_COLLECTION,
} from '@/lib/constants'
import { promoCodesGloballyDisabled } from '@/lib/promo-system-guard'
import { LATINO5VIP_PROMO_CODE } from '@/lib/staff-test-promo'
import { normalizeEmail } from '@/lib/normalize-email'
import { approveRegistrationRequest, transitionRegistrationRequest } from '@/services/registration-requests'
import * as checkoutHosted from '@/services/checkout-hosted-payment'
import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it, vi } from 'vitest'

let payload: Payload
let staffUserId: number
const offeringSlug = `promo-guard-${Date.now()}`

describe('registration pricing with promos disabled', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    expect(promoCodesGloballyDisabled()).toBe(true)
    const staff = await payload.find({ collection: 'users', limit: 1, overrideAccess: true })
    staffUserId = staff.docs[0]!.id
    await payload.create({
      collection: SERVICE_OFFERINGS_COLLECTION,
      data: {
        slug: offeringSlug,
        kind: 'self_development',
        status: 'published',
        title: 'Promo guard offering',
        audienceEligibility: 'all',
        pricingMode: 'quote_required',
        sortOrder: 1,
      },
      locale: 'ar',
      overrideAccess: true,
    })
  })

  it('rejects LATINO5VIP at registration API', async () => {
    const { submitRegistrationRequest } = await import('@/services/registration-requests')
    await expect(
      submitRegistrationRequest(payload, {
        serviceKind: 'studio_offering',
        serviceSlug: offeringSlug,
        fullName: 'Promo Block',
        email: normalizeEmail(`promo-block-${Date.now()}@example.test`),
        whatsappCountryCode: '+972',
        whatsappNationalNumber: '501234567',
        location: 'Haifa',
        gender: 'female',
        preferredLocale: 'ar',
        promoCode: LATINO5VIP_PROMO_CODE,
      }),
    ).rejects.toMatchObject({ code: 'promo_system_disabled' } as { code: string })
  })

  it('package lady-style-single charges 29000 minor with zero discount', async () => {
    vi.spyOn(checkoutHosted, 'attachHostedCheckoutToOrder').mockResolvedValue({
      checkoutUrl: 'https://pay.hyp.co.il/p/?Order=MOCK-PKG-290',
      paymentId: 1,
    } as Awaited<ReturnType<typeof checkoutHosted.attachHostedCheckoutToOrder>>)

    const slug = `lady-style-single-${Date.now()}`
    await payload.create({
      collection: 'private-lesson-offerings',
      data: {
        slug,
        status: 'published',
        title: 'Single lesson test',
        audienceEligibility: 'all',
        pricingMode: 'quote_required',
        sessionCount: 1,
      },
      locale: 'ar',
      overrideAccess: true,
    })

    const email = normalizeEmail(`pkg-290-${Date.now()}@example.test`)
    const { submitRegistrationRequest } = await import('@/services/registration-requests')
    const submitted = await submitRegistrationRequest(payload, {
      serviceKind: 'private_lesson_offering',
      serviceSlug: slug,
      fullName: 'Package Price',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      location: 'Haifa',
      gender: 'female',
      preferredLocale: 'ar',
      customerNotes: 'الرزمة المختارة: درس خاص واحد [lady-style-single]',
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

    const orders = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { registrationRequest: { equals: requestId } },
      overrideAccess: true,
    })
    expect(orders.totalDocs).toBe(1)
    const order = orders.docs[0]!
    expect(order.subtotalMinor).toBe(290_00)
    expect(order.discountMinor).toBe(0)
    expect(order.totalMinor).toBe(290_00)
  })
})
