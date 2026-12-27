// @vitest-environment node
import config from '@/payload.config'
import { POST as registrationPOST } from '@/server/academy-v1/routes/registration-requests'
import {
  ORDERS_COLLECTION,
  REGISTRATION_REQUESTS_COLLECTION,
  SERVICE_OFFERINGS_COLLECTION,
} from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import { assertRegistrationOrderPaymentIntegrity } from '@/lib/registration-order-pricing'
import {
  catalogPackagePriceMinor,
  resolveRegistrationPackageSlug,
} from '@/lib/registration-package-catalog'
import { LATINO5VIP_PROMO_CODE } from '@/lib/staff-test-promo'
import {
  approveRegistrationRequest,
  transitionRegistrationRequest,
} from '@/services/registration-requests'
import * as checkoutHosted from '@/services/checkout-hosted-payment'
import { hypAmountMatchesMinor } from '@/services/hyp/currency'
import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it, vi } from 'vitest'

let payload: Payload
let staffUserId: number
const inPersonSlug = `bachata-in-person-group-${Date.now()}`

function uniqueIp(): string {
  return `grp-reg-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function postRegistration(body: Record<string, unknown>) {
  return registrationPOST(
    new Request('http://localhost/api/academy/v1/registration-requests', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
        'X-Forwarded-For': uniqueIp(),
      },
      body: JSON.stringify(body),
    }),
  )
}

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
      title: 'Bachata in-person groups test',
      audienceEligibility: 'female_only',
      pricingMode: 'quote_required',
      sortOrder: 1,
    },
    locale: 'ar',
    overrideAccess: true,
  })
})

const GROUP_PACKAGES = [
  ['in-person-beginners-solo', 80_000] as const,
  ['in-person-beginners-pair', 70_000] as const,
  ['in-person-corporate-workshop', 130_000] as const,
]

describe('In-person group registration packages', () => {
  it.each(GROUP_PACKAGES)('accepts %s and prices at %i agorot', async (packageSlug, minor) => {
    const email = normalizeEmail(`grp-${packageSlug}-${Date.now()}@example.test`)
    const res = await postRegistration({
      serviceKind: 'studio_offering',
      serviceSlug: inPersonSlug,
      packageSlug,
      fullName: 'Group Student',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      location: 'Haifa',
      gender: 'female',
      preferredLocale: 'ar',
    })
    expect(res.status).toBe(201)
    const rows = await payload.find({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      where: { email: { equals: email } },
      limit: 1,
      overrideAccess: true,
    })
    const doc = rows.docs[0]!
    expect(resolveRegistrationPackageSlug(doc)).toBe(packageSlug)
    expect(catalogPackagePriceMinor(packageSlug)).toBe(minor)
    const snap = doc.serviceSnapshot as { packageSelectionKey?: string; selectedPackageSlug?: string }
    expect(snap.packageSelectionKey).toBe(packageSlug)
    expect(snap.selectedPackageSlug).toBe(packageSlug)
  })

  it('rejects unknown package selection', async () => {
    const email = normalizeEmail(`grp-bad-pkg-${Date.now()}@example.test`)
    const res = await postRegistration({
      serviceKind: 'studio_offering',
      serviceSlug: inPersonSlug,
      packageSlug: 'in-person-beginners-not-real',
      fullName: 'Bad Pkg',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      location: 'Haifa',
      gender: 'female',
    })
    expect(res.status).toBe(400)
    const json = (await res.json()) as { error?: string; code?: string }
    expect(json.error).toContain('Unknown package selection')
  })

  it('rejects male applicant for female-only in-person group service', async () => {
    const email = normalizeEmail(`grp-male-${Date.now()}@example.test`)
    const res = await postRegistration({
      serviceKind: 'studio_offering',
      serviceSlug: inPersonSlug,
      packageSlug: 'in-person-beginners-solo',
      fullName: 'Male Applicant',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      location: 'Haifa',
      gender: 'male',
    })
    expect(res.status).toBe(403)
  })

  it('approval uses catalog price for beginners solo without staff price (800 ILS)', async () => {
    vi.spyOn(checkoutHosted, 'attachHostedCheckoutToOrder').mockResolvedValue({
      checkoutUrl: 'https://pay.hyp.co.il/p/?Order=MOCK-GROUP-SOLO',
      paymentId: 1,
    } as Awaited<ReturnType<typeof checkoutHosted.attachHostedCheckoutToOrder>>)

    const email = normalizeEmail(`grp-approve-solo-${Date.now()}@example.test`)
    const submitted = (
      await postRegistration({
        serviceKind: 'studio_offering',
        serviceSlug: inPersonSlug,
        packageSlug: 'in-person-beginners-solo',
        fullName: 'Solo Approve',
        email,
        whatsappCountryCode: '+972',
        whatsappNationalNumber: '501234568',
        location: 'Haifa',
        gender: 'female',
        preferredLocale: 'ar',
      }).then((r) => r.json())
    ) as { requestReference: string }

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
    expect(orders.docs[0]!.totalMinor).toBe(80_000)
    expect(hypAmountMatchesMinor('800', 80_000)).toBe(true)
    await assertRegistrationOrderPaymentIntegrity(payload, orders.docs[0]!)
  })

  it('LATINO5VIP discounts catalog group package at approval (solo 800 → 8.00 ILS)', async () => {
    vi.spyOn(checkoutHosted, 'attachHostedCheckoutToOrder').mockResolvedValue({
      checkoutUrl: 'https://pay.hyp.co.il/p/?Order=MOCK-GROUP-PROMO',
      paymentId: 2,
    } as Awaited<ReturnType<typeof checkoutHosted.attachHostedCheckoutToOrder>>)

    const email = normalizeEmail(`grp-promo-${Date.now()}@example.test`)
    const res = await postRegistration({
      serviceKind: 'studio_offering',
      serviceSlug: inPersonSlug,
      packageSlug: 'in-person-beginners-solo',
      fullName: 'Promo Group',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234569',
      location: 'Haifa',
      gender: 'female',
      preferredLocale: 'ar',
      promoCode: LATINO5VIP_PROMO_CODE,
    })
    expect(res.status).toBe(201)
    const row = await payload.find({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      where: { email: { equals: email } },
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
    const order = orders.docs[0]!
    expect(order.subtotalMinor).toBe(80_000)
    expect(order.discountMinor).toBe(79_200)
    expect(order.totalMinor).toBe(800)
    expect(hypAmountMatchesMinor('8', 800)).toBe(true)
    await assertRegistrationOrderPaymentIntegrity(payload, order)
  })
})