// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import config from '@/payload.config'
import {
  classifyOrderJourneyFromOrder,
  hypReturnFrontendPath,
} from '@/lib/hyp-return-routing'
import { resetEnvCacheForTests } from '@/lib/env'
import { GET as hypReturnGET } from '@/server/academy-v1/routes/payment/hyp/return'
import { GET as returnViewGET } from '@/server/academy-v1/routes/payment/hyp/return-view'
import {
  ORDERS_COLLECTION,
  REGISTRATION_REQUESTS_COLLECTION,
  SERVICE_OFFERINGS_COLLECTION,
} from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import {
  approveRegistrationRequest,
  submitRegistrationRequest,
  transitionRegistrationRequest,
} from '@/services/registration-requests'
import { attachHostedCheckoutToOrder } from '@/services/checkout-hosted-payment'
import * as checkoutHosted from '@/services/checkout-hosted-payment'
import { createCheckoutOrder } from '@/services/checkout'
import { createGiftCheckout } from '@/services/gift-checkout'
import { resetHypConfigCacheForTests } from '@/services/hyp'
import { COURSES_COLLECTION, GIFT_PRODUCTS_COLLECTION, STUDENTS_COLLECTION } from '@/lib/constants'
import type { Course, Order } from '@/payload-types'
import { getPayload, type Payload } from 'payload'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

const studioRoot = path.resolve(fileURLToPath(new URL('../../../seham-studio', import.meta.url)))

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
  process.env.FRONTEND_URL = process.env.FRONTEND_URL ?? 'http://localhost:3000'
  resetHypConfigCacheForTests()
  resetEnvCacheForTests()
}

function restoreEnv() {
  process.env = { ...envSnapshot }
  resetHypConfigCacheForTests()
  resetEnvCacheForTests()
}

function mockHypVerifyOk() {
  return vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    text: async () => 'CCode=0',
  } as Response)
}

async function createCommerceReadyCourse(): Promise<Course> {
  const created = await payload.create({
    collection: COURSES_COLLECTION,
    data: {
      slug: `hyp-ret-co-${Date.now()}`,
      title: 'Return routing course',
      status: 'published',
      visibility: 'public',
      purchasable: true,
      pricing: [{ currency: 'USD', amountMinor: 11000, enabled: true, acceptedForPayment: true }],
      accessDuration: { kind: 'calendar_months', value: 12 },
    },
    locale: 'en',
    overrideAccess: true,
  })
  return payload.update({
    collection: COURSES_COLLECTION,
    id: created.id,
    data: { commercialReady: true, purchasable: true, title: 'Return routing course' },
    locale: 'en',
    overrideAccess: true,
    context: { preserveCommercialReady: true },
  }) as Promise<Course>
}

describe('Hyp return journey routing', { timeout: 120_000 }, () => {
  const inPersonSlug = `hyp-ret-inperson-${Date.now()}`

  beforeAll(async () => {
    payload = await getPayload({ config })
    const staff = await payload.find({ collection: 'users', limit: 1, overrideAccess: true })
    staffUserId = staff.docs[0]?.id ?? 1

    await payload.create({
      collection: SERVICE_OFFERINGS_COLLECTION,
      data: {
        slug: inPersonSlug,
        kind: 'in_person_course',
        status: 'published',
        title: 'In-person regression offering',
        audienceEligibility: 'all',
        pricingMode: 'quote_required',
        sortOrder: 1,
      },
      locale: 'en',
      overrideAccess: true,
    })
  })

  afterEach(() => {
    restoreEnv()
    vi.restoreAllMocks()
  })

  it('classifies journeys from persisted order shape only', () => {
    const regOrder = {
      registrationRequest: 1,
      items: [{ productType: 'studio_service' }],
    } as Order
    expect(classifyOrderJourneyFromOrder(regOrder)).toBe('registration')

    const giftOrder = {
      registrationRequest: null,
      items: [{ productType: 'gift_product' }],
    } as Order
    expect(classifyOrderJourneyFromOrder(giftOrder)).toBe('gift')

    const courseOrder = {
      registrationRequest: null,
      items: [{ productType: 'online_course' }],
    } as Order
    expect(classifyOrderJourneyFromOrder(courseOrder)).toBe('recorded_course')

    const mixed = {
      registrationRequest: null,
      items: [{ productType: 'gift_product' }, { productType: 'online_course' }],
    } as Order
    expect(classifyOrderJourneyFromOrder(mixed)).toBe('unknown')
  })

  it('REG-shaped in-person registration return never hits checkout.html', async () => {
    enableHypTestEnv()
    vi.spyOn(checkoutHosted, 'attachHostedCheckoutToOrder').mockResolvedValue({
      checkoutUrl: 'https://pay.hyp.co.il/p/?Order=MOCK-REG-RET',
      paymentId: 1,
    } as Awaited<ReturnType<typeof checkoutHosted.attachHostedCheckoutToOrder>>)
    const email = normalizeEmail(`hyp-ret-reg-${Date.now()}@example.test`)
    const submitted = await submitRegistrationRequest(payload, {
      serviceKind: 'studio_offering',
      serviceSlug: inPersonSlug,
      fullName: 'In Person Payer',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      location: 'Haifa',
      gender: 'female',
      preferredLocale: 'en',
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
      finalPriceIls: 290,
      currency: 'ILS',
      locale: 'en',
    })

    const orders = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { registrationRequest: { equals: requestId } },
      limit: 1,
      depth: 1,
      overrideAccess: true,
    })
    const order = orders.docs[0]!
    expect(order.items?.[0]?.productType).toBe('studio_service')

    const txn = `hyp-reg-ret-${Date.now()}`
    vi.stubGlobal('fetch', mockHypVerifyOk())

  const url = `http://localhost:3000/api/academy/v1/payment/hyp/return?Id=${txn}&CCode=0&Amount=2.9&Coin=1&Order=${order.orderReference}&KEY=secret&PassP=secret`
    const res = await hypReturnGET(new Request(url))
    expect(res.status).toBe(302)
    const location = res.headers.get('Location') ?? ''
    expect(location).toContain('/en/registration-payment-return.html')
    expect(location).not.toContain('checkout.html')
    expect(location).toContain(`order=${order.orderReference}`)
  })

  it('recorded-course return still uses checkout.html', async () => {
    enableHypTestEnv()
    const course = await createCommerceReadyCourse()
    const email = normalizeEmail(`hyp-ret-course-${Date.now()}@example.test`)
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Course',
        lastName: 'Buyer',
        email,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `hyp-ret-course-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => 'action=pay&signature=abc&Amount=110',
      } as Response),
    })

    vi.stubGlobal('fetch', mockHypVerifyOk())
    const txn = `hyp-course-ret-${Date.now()}`
    const url = `http://localhost:3000/api/academy/v1/payment/hyp/return?Id=${txn}&CCode=0&Amount=110&Coin=2&Order=${checkout.orderReference}&KEY=secret&PassP=secret`
    const res = await hypReturnGET(
      new Request(url, {
        headers: { Cookie: 'seham_checkout_return_locale=en' },
      }),
    )
    const location = res.headers.get('Location') ?? ''
    expect(location).toContain('/en/checkout.html')
    expect(location).not.toContain('registration-payment-return')
  })

  it('gift return uses gift-payment-return.html', async () => {
    enableHypTestEnv()
    const course = await payload.find({
      collection: COURSES_COLLECTION,
      limit: 1,
      overrideAccess: true,
    })
    const courseId = course.docs[0]!.id
    const giftProduct = (await payload.create({
      collection: GIFT_PRODUCTS_COLLECTION,
      data: {
        slug: `hyp-ret-gift-${Date.now()}`,
        giftType: 'online_course',
        fulfillmentMode: 'digital_course',
        sortOrder: 100,
        status: 'published',
        relatedCourse: courseId,
        availability: { commercialReady: true, publicListing: false },
        pricing: [{ currency: 'USD', amountMinor: 11000, purchasable: true }],
        title: 'Gift for return routing',
      },
      overrideAccess: true,
    })) as import('@/payload-types').GiftProduct
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Gift',
        lastName: 'Buyer',
        email: normalizeEmail(`hyp-ret-gift-${Date.now()}@example.test`),
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const giftOrder = await createGiftCheckout(payload, student, {
      giftSlug: giftProduct.slug!,
      currency: 'USD',
      deliveryChannel: 'whatsapp',
      senderName: 'Sender',
      senderEmail: 'sender@example.test',
      senderWhatsAppCountryCode: '+972',
      senderWhatsAppNationalNumber: '509998877',
      recipientName: 'Recipient',
      recipientWhatsAppCountryCode: '+972',
      recipientWhatsAppNationalNumber: '525300000',
      idempotencyKey: `gift-ret-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, giftOrder, {
      hypFetch: vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => 'action=pay&signature=abc&Amount=100',
      } as Response),
    })

    vi.stubGlobal('fetch', mockHypVerifyOk())
    const txn = `hyp-gift-ret-${Date.now()}`
    const url = `http://localhost:3000/api/academy/v1/payment/hyp/return?Id=${txn}&CCode=0&Amount=110&Coin=2&Order=${giftOrder.orderReference}&KEY=secret&PassP=secret`
    const res = await hypReturnGET(new Request(url))
    const location = res.headers.get('Location') ?? ''
    expect(location).toContain('/gift-payment-return.html')
    expect(location).not.toContain('checkout.html')
  })

  it('return-view is public and omits customer PII', async () => {
    enableHypTestEnv()
    vi.spyOn(checkoutHosted, 'attachHostedCheckoutToOrder').mockResolvedValue({
      checkoutUrl: 'https://pay.hyp.co.il/p/?Order=MOCK-VIEW',
      paymentId: 1,
    } as Awaited<ReturnType<typeof checkoutHosted.attachHostedCheckoutToOrder>>)
    const email = normalizeEmail(`hyp-ret-view-${Date.now()}@example.test`)
    const submitted = await submitRegistrationRequest(payload, {
      serviceKind: 'studio_offering',
      serviceSlug: inPersonSlug,
      fullName: 'Secret Name',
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
      finalPriceIls: 200,
      currency: 'ILS',
      locale: 'ar',
    })
    const orders = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { registrationRequest: { equals: requestId } },
      limit: 1,
      overrideAccess: true,
    })
    const orderRef = orders.docs[0]!.orderReference

    const res = await returnViewGET(
      new Request(`http://localhost:3000/api/academy/v1/payment/hyp/return-view?order=${orderRef}`),
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as { view?: Record<string, unknown> }
    const view = body.view ?? {}
    expect(view.journey).toBe('registration')
    expect(view.orderReference).toBe(orderRef)
    expect(view).toMatchObject({
      paymentSettled: false,
      amountMinor: expect.any(Number),
      currency: 'ILS',
      paidAt: null,
      invoiceDownloadPath: null,
      invoiceDeliveryStatus: 'none',
      libraryAccessAvailable: false,
    })
    expect(JSON.stringify(view)).not.toContain(email)
    expect(JSON.stringify(view)).not.toContain('Secret Name')
  })

  it('static registration return pages exclude checkout auth integration', () => {
    const paths = [
      'registration-payment-return.html',
      'en/registration-payment-return.html',
      'gift-payment-return.html',
      'en/gift-payment-return.html',
      'payment-return.html',
      'en/payment-return.html',
    ]
    for (const rel of paths) {
      const full = path.join(studioRoot, rel)
      expect(fs.existsSync(full), full).toBe(true)
      const html = fs.readFileSync(full, 'utf8')
      expect(html).not.toContain('academy-integration.js')
      expect(html).not.toContain('auth-gate.css')
      expect(html).toContain('payment-return-page.js')
    }
    expect(hypReturnFrontendPath('registration', 'en')).toBe('/en/registration-payment-return.html')
    const js = fs.readFileSync(path.join(studioRoot, 'js/payment-return-page.js'), 'utf8')
    expect(js).toContain('parseViewBody')
    expect(js).toContain('paymentSettled')
    expect(js).not.toContain('pack.body.data.view')
  })
})