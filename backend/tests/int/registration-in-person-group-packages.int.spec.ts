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
  BACHATA_LADY_STYLE_IN_PERSON_SERVICE_SLUG,
  catalogPackagePriceMinor,
  IN_PERSON_PACKAGE_TO_CATALOG_SLUG,
  PUBLISHED_IN_PERSON_DOM_PACKAGE_KEYS,
  resolveRegistrationPackageSlug,
} from '@/lib/registration-package-catalog'
import { LATINO5VIP_PERCENT_OFF } from '@/lib/latino5vip-promo'
import { LATINO5VIP_PROMO_CODE } from '@/lib/staff-test-promo'
import {
  approveRegistrationRequest,
  transitionRegistrationRequest,
} from '@/services/registration-requests'
import * as checkoutHosted from '@/services/checkout-hosted-payment'
import { resetHypConfigCacheForTests } from '@/services/hyp'

const realAttachHostedCheckout = checkoutHosted.attachHostedCheckoutToOrder.bind(checkoutHosted)
import { hypAmountMatchesMinor } from '@/services/hyp/currency'
import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it, vi } from 'vitest'

let payload: Payload
let staffUserId: number
const inPersonSlug = BACHATA_LADY_STYLE_IN_PERSON_SERVICE_SLUG

function latino5VipCharge(subtotalMinor: number) {
  const discountMinor = Math.floor((subtotalMinor * LATINO5VIP_PERCENT_OFF) / 100)
  return { subtotalMinor, discountMinor, totalMinor: subtotalMinor - discountMinor }
}

function mockHostedCheckoutWithHyp() {
  const hypFetch = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    text: async () => 'action=pay&signature=mock&Amount=1',
  } as Response)
  return vi.spyOn(checkoutHosted, 'attachHostedCheckoutToOrder').mockImplementation((pl, student, checkout, options) =>
    realAttachHostedCheckout(pl, student, checkout, { ...options, hypFetch }),
  )
}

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

function enableHypForTests() {
  process.env.PAYMENT_PROVIDER = 'hyp'
  process.env.HYP_PAYMENTS_ENABLED = 'true'
  process.env.HYP_TERMINAL_ID = '0010012345'
  process.env.HYP_API_KEY = 'test-key'
  process.env.HYP_API_PASSP = 'test-pass'
  resetHypConfigCacheForTests()
}

beforeAll(async () => {
  enableHypForTests()
  payload = await getPayload({ config: await config })
  const staff = await payload.find({ collection: 'users', limit: 1, overrideAccess: true })
  staffUserId = staff.docs[0]!.id
  const existing = await payload.find({
    collection: SERVICE_OFFERINGS_COLLECTION,
    where: { slug: { equals: inPersonSlug } },
    limit: 1,
    overrideAccess: true,
  })
  if (!existing.docs[0]) {
    await payload.create({
      collection: SERVICE_OFFERINGS_COLLECTION,
      data: {
        slug: inPersonSlug,
        kind: 'in_person_course',
        status: 'published',
        title: 'Bachata lady style in person',
        audienceEligibility: 'female_only',
        pricingMode: 'quote_required',
        sortOrder: 1,
      },
      locale: 'ar',
      overrideAccess: true,
    })
  }
})

const ALL_IN_PERSON_PACKAGES: ReadonlyArray<readonly [string, number]> = [
  ['in-person-private-single', 290_00],
  ['in-person-private-pack-5', 1_200_00],
  ['in-person-private-pack-10', 1_900_00],
  ['in-person-friends-workshop', 50_000],
  ['in-person-beginners-solo', 80_000],
  ['in-person-beginners-pair', 70_000],
  ['in-person-corporate-workshop', 130_000],
  ['in-person-couples-pack-8', 304_000],
  ['in-person-couples-pack-12', 420_000],
  ['in-person-couples-pack-17', 544_000],
  ['in-person-couples-workshop', 50_000],
  ['in-person-couples-group-course', 180_000],
]

describe('In-person registration packages (published AR/EN catalog)', () => {
  it('covers every data-in-person-package key', () => {
    expect(ALL_IN_PERSON_PACKAGES.map(([k]) => k).sort()).toEqual(
      [...PUBLISHED_IN_PERSON_DOM_PACKAGE_KEYS].sort(),
    )
  })

  it.each(ALL_IN_PERSON_PACKAGES)(
    'accepts %s on bachata-lady-style-in-person at %i agorot',
    async (packageSlug, minor) => {
      const email = normalizeEmail(`ip-${packageSlug}-${Date.now()}@example.test`)
      const gender = packageSlug.startsWith('in-person-couples-') ? 'male' : 'female'
      const res = await postRegistration({
        serviceKind: 'studio_offering',
        serviceSlug: inPersonSlug,
        packageSlug,
        fullName: 'In Person Student',
        email,
        whatsappCountryCode: '+972',
        whatsappNationalNumber: '501234567',
        location: 'Haifa',
        gender,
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
      const catalog = IN_PERSON_PACKAGE_TO_CATALOG_SLUG[packageSlug]
      expect(resolveRegistrationPackageSlug(doc)).toBe(catalog)
      expect(catalogPackagePriceMinor(catalog)).toBe(minor)
      const snap = doc.serviceSnapshot as {
        packageSelectionKey?: string
        selectedPackageSlug?: string
      }
      expect(snap.packageSelectionKey).toBe(packageSlug)
      expect(snap.selectedPackageSlug).toBe(catalog)
    },
  )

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

  it('rejects in-person package on unrelated studio offering', async () => {
    const otherSlug = `other-studio-${Date.now()}`
    await payload.create({
      collection: SERVICE_OFFERINGS_COLLECTION,
      data: {
        slug: otherSlug,
        kind: 'in_person_course',
        status: 'published',
        title: 'Other studio',
        audienceEligibility: 'all',
        pricingMode: 'quote_required',
        sortOrder: 99,
      },
      locale: 'ar',
      overrideAccess: true,
    })
    const res = await postRegistration({
      serviceKind: 'studio_offering',
      serviceSlug: otherSlug,
      packageSlug: 'in-person-beginners-solo',
      fullName: 'Wrong Service',
      email: normalizeEmail(`ip-wrong-svc-${Date.now()}@example.test`),
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      location: 'Haifa',
      gender: 'female',
    })
    expect(res.status).toBe(400)
    const json = (await res.json()) as { code?: string }
    expect(json.code).toBe('package_service_mismatch')
  })

  it('rejects male on female-only group even with forged couples note (no packageSlug)', async () => {
    const res = await postRegistration({
      serviceKind: 'studio_offering',
      serviceSlug: inPersonSlug,
      packageSlug: 'in-person-beginners-solo',
      fullName: 'Forged Note Male',
      email: normalizeEmail(`ip-forged-note-${Date.now()}@example.test`),
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      location: 'Haifa',
      gender: 'male',
      customerNotes: 'Selected [in-person-couples-workshop]',
    })
    expect(res.status).toBe(403)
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
    mockHostedCheckoutWithHyp()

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

  it.each(ALL_IN_PERSON_PACKAGES)('accepts LATINO5VIP at submit for %s', async (packageSlug) => {
    const email = normalizeEmail(`ip-promo-submit-${packageSlug}-${Date.now()}@example.test`)
    const gender = packageSlug.startsWith('in-person-couples-') ? 'male' : 'female'
    const res = await postRegistration({
      serviceKind: 'studio_offering',
      serviceSlug: inPersonSlug,
      packageSlug,
      fullName: 'Promo Submit',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234569',
      location: 'Haifa',
      gender,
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
    expect(row.docs[0]?.promoCode).toBe(LATINO5VIP_PROMO_CODE)
  })

  it('LATINO5VIP at staff approval prices every catalog package', async () => {
    enableHypForTests()
    mockHostedCheckoutWithHyp()

    for (const [packageSlug, subtotalMinor] of ALL_IN_PERSON_PACKAGES) {
      const expected = latino5VipCharge(subtotalMinor)
      const gender = packageSlug.startsWith('in-person-couples-') ? 'male' : 'female'
      const email = normalizeEmail(`ip-promo-appr-${packageSlug}-${Date.now()}@example.test`)
      const submitted = (
        await postRegistration({
          serviceKind: 'studio_offering',
          serviceSlug: inPersonSlug,
          packageSlug,
          fullName: 'Promo Approve',
          email,
          whatsappCountryCode: '+972',
          whatsappNationalNumber: '501234570',
          location: 'Haifa',
          gender,
          preferredLocale: 'ar',
          promoCode: LATINO5VIP_PROMO_CODE,
        }).then((r) => r.json())
      ) as { requestReference: string }
      expect(submitted.requestReference).toBeTruthy()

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
      const order = orders.docs[0]!
      expect(order.subtotalMinor).toBe(expected.subtotalMinor)
      expect(order.discountMinor).toBe(expected.discountMinor)
      expect(order.totalMinor).toBe(expected.totalMinor)
      await assertRegistrationOrderPaymentIntegrity(payload, order)
    }
  }, 120_000)
})