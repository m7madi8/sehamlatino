// @vitest-environment node
import config from '@/payload.config'
import { GET as giftPageGET } from '@/app/(gift)/gift/[token]/route'
import { createStudioFileGet } from '@/studio/create-studio-route'
import { renderNotificationEmail } from '@/email/templates/registry'

const redeemGiftPageGET = createStudioFileGet('redeem-gift.html')
import { GET as claimGET } from '@/server/academy-v1/routes/gifts/claim/[token]'
import { POST as claimContinuePOST } from '@/server/academy-v1/routes/gifts/claim/[token]/continue'
import { POST as claimOpenPOST } from '@/server/academy-v1/routes/gifts/claim/[token]/open'
import { POST as claimRevealPOST } from '@/server/academy-v1/routes/gifts/claim/[token]/reveal'
import { GET as giftsGET } from '@/server/academy-v1/routes/gifts'
import { POST as checkoutPOST } from '@/server/academy-v1/routes/gifts/checkout'
import { POST as redeemPOST } from '@/server/academy-v1/routes/me/gifts/redeem'
import {
  GET as redeemSessionGET,
  POST as redeemSessionPOST,
} from '@/server/academy-v1/routes/me/gifts/redeem-session'
import {
  COURSES_COLLECTION,
  ENROLLMENTS_COLLECTION,
  GIFT_PRODUCTS_COLLECTION,
  GIFT_VOUCHERS_COLLECTION,
  NOTIFICATION_OUTBOX_COLLECTION,
  ORDERS_COLLECTION,
} from '@/lib/constants'
import { resetEnvCacheForTests } from '@/lib/env'
import { decryptGiftCode, decryptGiftPageToken } from '@/lib/gift-code-cipher'
import { hashGiftCode } from '@/lib/gift-code'
import { hashGiftPageToken } from '@/lib/gift-token'
import { normalizeEmail } from '@/lib/normalize-email'
import { attachHostedCheckoutToOrder } from '@/services/checkout-hosted-payment'
import { fulfillCommerceOrderAfterSettlement } from '@/services/commerce-order-fulfillment'
import { applyVerifiedPaymentSettlement } from '@/services/commerce-payment-settlement'
import { createGiftCheckout } from '@/services/gift-checkout'
import { issueGiftVoucherAfterPayment } from '@/services/gift-issuance'
import {
  afterGiftPaid,
  deliverGiftWhatsApp,
  processDueGiftWhatsAppRetries,
} from '@/services/gift-notifications'
import { issueTestGiftVoucher } from '@/services/gift-redemption'
import { dispatchQueuedEmail } from '@/services/transactional-email'
import { resetHypConfigCacheForTests } from '@/services/hyp'
import { confirmHypPaymentReturn } from '@/services/hyp-return-confirmation'
import type { GiftProduct, Student } from '@/payload-types'
import { getPayload, type Payload } from 'payload'
import { mintStudentSessionCookie } from '../helpers/student-session-cookie'

import { afterEach, beforeAll, describe, it, expect, vi } from 'vitest'

let payload: Payload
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

function explicitGiftSender(channel: 'email' | 'whatsapp' = 'whatsapp') {
  return {
    deliveryChannel: channel,
    senderName: 'Explicit Sender',
    senderEmail: 'explicit-sender@example.test',
    senderWhatsAppCountryCode: '+972',
    senderWhatsAppNationalNumber: '509998877',
  }
}

function mockSignFetch() {
  return vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    text: async () => 'action=pay&signature=abc&Amount=110',
  } as Response)
}

async function createStudent(label: string): Promise<Student> {
  return payload.create({
    collection: 'students',
    data: {
      firstName: 'Gift',
      lastName: label,
      email: normalizeEmail(`gift-${label}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`),
      password: 'SehamTest2026!',
      accountStatus: 'active',
    },
    overrideAccess: true,
  }) as Promise<Student>
}

function tokenParams(token: string) {
  return { params: Promise.resolve({ token }) }
}

let ipCounter = 0
function publicPost(path: string, init?: RequestInit) {
  ipCounter += 1
  return new Request(`http://localhost${path}`, {
    method: 'POST',
    ...init,
    headers: { 'x-forwarded-for': `10.77.${Math.floor(ipCounter / 250)}.${ipCounter % 250}`, ...(init?.headers ?? {}) },
  })
}

describe('Gift commerce & redemption (Phase 11 + delivery pipeline)', { timeout: 120_000 }, () => {
  let onlineGift: GiftProduct
  let paidGift: GiftProduct

  beforeAll(async () => {
    payload = await getPayload({ config: await config })

    const course = await payload.find({
      collection: COURSES_COLLECTION,
      where: { slug: { equals: 'bachata-lady-style' } },
      limit: 1,
      overrideAccess: true,
    })
    const courseId = course.docs[0]!.id

    const existing = await payload.find({
      collection: GIFT_PRODUCTS_COLLECTION,
      where: { slug: { equals: 'online-course-gift' } },
      limit: 1,
      overrideAccess: true,
    })
    onlineGift =
      (existing.docs[0] as GiftProduct | undefined) ??
      ((await payload.create({
        collection: GIFT_PRODUCTS_COLLECTION,
        data: {
          slug: 'online-course-gift',
          giftType: 'online_course',
          modalProgramValue: 'online-course',
          fulfillmentMode: 'digital_course',
          sortOrder: 3,
          status: 'published',
          relatedCourse: courseId,
          availability: { commercialReady: false, publicListing: true },
          pricing: [
            { currency: 'ILS', amountMinor: 33500, purchasable: false },
            { currency: 'USD', amountMinor: 11000, purchasable: false },
          ],
          title: 'Online course gift',
        },
        overrideAccess: true,
      })) as GiftProduct)

    const pagePricedGifts = [
      {
        slug: 'private-lesson-gift',
        giftType: 'private_lesson' as const,
        modalProgramValue: 'private-lesson',
        fulfillmentMode: 'manual_private' as const,
        sortOrder: 1,
        title: 'Private lesson gift',
        pricing: [
          { currency: 'ILS' as const, amountMinor: 29000, purchasable: false },
          { currency: 'USD' as const, amountMinor: 8700, purchasable: false },
        ],
      },
      {
        slug: 'studio-course-gift',
        giftType: 'studio_course' as const,
        modalProgramValue: 'in-person-course',
        fulfillmentMode: 'manual_studio' as const,
        sortOrder: 2,
        title: 'Studio course gift',
        pricing: [{ currency: 'ILS' as const, amountMinor: 80000, purchasable: false }],
      },
    ]
    for (const gift of pagePricedGifts) {
      const found = await payload.find({
        collection: GIFT_PRODUCTS_COLLECTION,
        where: { slug: { equals: gift.slug } },
        limit: 1,
        overrideAccess: true,
      })
      if (!found.docs[0]) {
        await payload.create({
          collection: GIFT_PRODUCTS_COLLECTION,
          data: {
            slug: gift.slug,
            giftType: gift.giftType,
            modalProgramValue: gift.modalProgramValue,
            fulfillmentMode: gift.fulfillmentMode,
            sortOrder: gift.sortOrder,
            status: 'published',
            availability: { commercialReady: false, publicListing: true },
            pricing: gift.pricing,
            title: gift.title,
          },
          overrideAccess: true,
        })
      } else {
        const currentKey = (found.docs[0].pricing ?? [])
          .map((row) => `${row.currency}:${row.amountMinor}`)
          .sort()
          .join('|')
        const nextKey = gift.pricing
          .map((row) => `${row.currency}:${row.amountMinor}`)
          .sort()
          .join('|')
        if (currentKey !== nextKey) {
          await payload.update({
            collection: GIFT_PRODUCTS_COLLECTION,
            id: found.docs[0].id,
            data: { pricing: gift.pricing },
            overrideAccess: true,
          })
        }
      }
    }

    paidGift = (await payload.create({
      collection: GIFT_PRODUCTS_COLLECTION,
      data: {
        slug: `paid-online-gift-${Date.now()}`,
        giftType: 'online_course',
        fulfillmentMode: 'digital_course',
        sortOrder: 99,
        status: 'published',
        relatedCourse: courseId,
        availability: { commercialReady: true, publicListing: false },
        pricing: [{ currency: 'USD', amountMinor: 11000, purchasable: true }],
        title: 'Paid online course gift',
      },
      overrideAccess: true,
    })) as GiftProduct
  })

  afterEach(() => {
    restoreEnv()
    vi.restoreAllMocks()
  })

  it('lists published gift products', async () => {
    const res = await giftsGET(new Request('http://localhost/api/academy/v1/gifts?locale=en'))
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      gifts: { slug: string; displayPrices: { currency: string; amountMinor: number; displayAmount: string }[] }[]
    }
    expect(body.gifts.some((g) => g.slug === 'online-course-gift')).toBe(true)
    const bySlug = Object.fromEntries(body.gifts.map((gift) => [gift.slug, gift]))
    expect(bySlug['private-lesson-gift']?.displayPrices).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ currency: 'ILS', amountMinor: 29000, displayAmount: '₪290' }),
        expect.objectContaining({ currency: 'USD', amountMinor: 8700, displayAmount: '$87' }),
      ]),
    )
    expect(bySlug['studio-course-gift']?.displayPrices).toEqual([
      expect.objectContaining({ currency: 'ILS', amountMinor: 80000, displayAmount: '₪800' }),
    ])
    expect(bySlug['online-course-gift']?.displayPrices).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ currency: 'ILS', amountMinor: 33500, displayAmount: '₪335' }),
        expect.objectContaining({ currency: 'USD', amountMinor: 11000, displayAmount: '$110' }),
      ]),
    )
  })

  it('rejects gift checkout for a product that is not commercially ready', async () => {
    enableHypTestEnv()
    const previous = await payload.findByID({
      collection: GIFT_PRODUCTS_COLLECTION,
      id: onlineGift.id,
      depth: 0,
      overrideAccess: true,
    })
    await payload.update({
      collection: GIFT_PRODUCTS_COLLECTION,
      id: onlineGift.id,
      data: {
        availability: { commercialReady: false, publicListing: true },
        pricing: (previous.pricing || []).map((row) => ({
          currency: row.currency,
          amountMinor: row.amountMinor,
          purchasable: false,
        })),
      },
      overrideAccess: true,
    })
    try {
      const student = await createStudent('buy-notready')
      const cookie = await mintStudentSessionCookie(payload, { id: student.id, email: student.email })
      const res = await checkoutPOST(
        new Request('http://localhost/api/academy/v1/gifts/checkout', {
          method: 'POST',
          headers: {
            cookie,
            'content-type': 'application/json',
            'Idempotency-Key': `gift-nr-${Date.now()}`,
          },
          body: JSON.stringify({
            giftSlug: 'online-course-gift',
            currency: 'ILS',
            ...explicitGiftSender(),
            recipientName: 'Mira',
            recipientWhatsAppCountryCode: '+972',
            recipientWhatsAppNationalNumber: '525300000',
          }),
        }),
      )
      expect(res.status).toBe(403)
      expect(((await res.json()) as { code?: string }).code).toBe('commerce_not_ready')
    } finally {
      await payload.update({
        collection: GIFT_PRODUCTS_COLLECTION,
        id: onlineGift.id,
        data: {
          availability: previous.availability,
          pricing: previous.pricing,
        },
        overrideAccess: true,
      })
    }
  })

  it('applies LATINO5VIP as 99% off paid gift checkout (Hyp total stays above zero)', async () => {
    enableHypTestEnv()
    const fetchMock = mockSignFetch()
    vi.stubGlobal('fetch', fetchMock)
    const student = await createStudent('gift-promo')
    const idem = `gift-promo-${Date.now()}`
    const checkout = await createGiftCheckout(payload, student, {
      giftSlug: paidGift.slug,
      currency: 'USD',
      promoCode: 'LATINO5VIP',
      ...explicitGiftSender('email'),
      recipientName: 'Mira',
      recipientEmail: 'mira-promo@example.test',
      idempotencyKey: idem,
    })
    expect(checkout.totalMinor).toBe(110)
    const hosted = await attachHostedCheckoutToOrder(payload, student, checkout, { hypFetch: fetchMock })
    expect(hosted.totalMinor).toBe(110)
    expect(fetchMock).toHaveBeenCalled()
    const orders = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      overrideAccess: true,
    })
    const order = orders.docs[0]!
    expect(order.subtotalMinor).toBe(11_000)
    expect(order.discountMinor).toBe(10_890)
    expect(order.totalMinor).toBe(110)
    expect(order.paymentStatus).toBe('unpaid')
    vi.unstubAllGlobals()
  })

  it('rejects client-supplied prices and invalid recipient phones', async () => {
    enableHypTestEnv()
    const student = await createStudent('buy-invalid')
    const cookie = await mintStudentSessionCookie(payload, { id: student.id, email: student.email })
    const post = (body: Record<string, unknown>) =>
      checkoutPOST(
        new Request('http://localhost/api/academy/v1/gifts/checkout', {
          method: 'POST',
          headers: {
            cookie,
            'content-type': 'application/json',
            'Idempotency-Key': `gift-inv-${Date.now()}-${Math.random()}`,
          },
          body: JSON.stringify(body),
        }),
      )

    const tampered = await post({ giftSlug: paidGift.slug, currency: 'USD', amountMinor: 1 })
    expect(tampered.status).toBe(400)

    const badPhone = await post({
      giftSlug: paidGift.slug,
      currency: 'USD',
      ...explicitGiftSender(),
      recipientName: 'Mira',
      recipientWhatsAppCountryCode: '+972',
      recipientWhatsAppNationalNumber: 'abc',
    })
    const missingEmail = await post({
      giftSlug: paidGift.slug,
      currency: 'USD',
      ...explicitGiftSender('email'),
      recipientName: 'Mira',
    })
    expect(missingEmail.status).toBe(400)
    expect(badPhone.status).toBe(400)
  })

  it('lets a guest start gift checkout without a student session', async () => {
    enableHypTestEnv()
    const incomplete = await checkoutPOST(
      new Request('http://localhost/api/academy/v1/gifts/checkout', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'Idempotency-Key': `gift-guest-incomplete-${Date.now()}`,
        },
        body: JSON.stringify({ giftSlug: paidGift.slug, currency: 'USD' }),
      }),
    )
    expect(incomplete.status).toBe(400)
    expect(((await incomplete.json()) as { code?: string }).code).not.toBe('auth_required')

    const key = `gift-guest-${Date.now()}`
    const body = {
      giftSlug: paidGift.slug,
      currency: 'USD' as const,
      ...explicitGiftSender('email'),
      recipientName: 'Mira',
      recipientEmail: 'mira-guest@example.test',
      idempotencyKey: key,
    }
    const first = await createGiftCheckout(payload, null, body)
    const replay = await createGiftCheckout(payload, null, body)
    expect(replay.orderReference).toBe(first.orderReference)

    const orders = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: first.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    const order = orders.docs[0]!
    expect(order.student ?? null).toBeNull()
    const snapshot = order.customerSnapshot as { email?: string; gift?: { senderEmail?: string } }
    expect(snapshot.email).toBe('explicit-sender@example.test')
    expect(snapshot.gift?.senderEmail).toBe('explicit-sender@example.test')

    const hosted = await attachHostedCheckoutToOrder(payload, null, first, { hypFetch: mockSignFetch() })
    expect(hosted.checkoutUrl).toBeTruthy()
  })

  it('creates a pending gift order with metadata, issues NO voucher before payment, and replays idempotently', async () => {
    enableHypTestEnv()
    const buyer = await createStudent('buy-pending')
    const key = `gift-pend-${Date.now()}`
    const body = {
      giftSlug: paidGift.slug,
      currency: 'USD' as const,
      ...explicitGiftSender(),
      recipientName: 'Mira',
      recipientWhatsAppCountryCode: '+972',
      recipientWhatsAppNationalNumber: '52 530 0001',
      recipientEmail: 'mira@example.test',
      giftMessage: 'Happy birthday',
      idempotencyKey: key,
    }
    const first = await createGiftCheckout(payload, buyer, body)
    const replay = await createGiftCheckout(payload, buyer, body)
    expect(replay.orderReference).toBe(first.orderReference)
    expect(first.totalMinor).toBe(11000)

    await expect(
      createGiftCheckout(payload, buyer, { ...body, recipientName: 'Someone else' }),
    ).rejects.toMatchObject({ code: 'idempotency_conflict' })

    const orders = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: first.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    const order = orders.docs[0]!
    expect(order.items?.[0]?.productType).toBe('gift_product')
    const snapshot = order.customerSnapshot as { gift?: { recipientWhatsappE164?: string; senderEmail?: string } }
    expect(snapshot.gift?.recipientWhatsappE164).toBe('+972525300001')
    expect(snapshot.gift?.senderEmail).toBe('explicit-sender@example.test')
    expect(snapshot.gift?.senderEmail).not.toBe(buyer.email)

    const vouchers = await payload.count({
      collection: GIFT_VOUCHERS_COLLECTION,
      where: { relatedOrder: { equals: order.id } },
      overrideAccess: true,
    })
    expect(vouchers.totalDocs).toBe(0)
  })

  it('does not issue before settlement; after verified payment issues one voucher, no buyer enrollment, no raw code in outbox', async () => {
    enableHypTestEnv()
    const buyer = await createStudent('buy-paid')
    const checkout = await createGiftCheckout(payload, buyer, {
      giftSlug: paidGift.slug,
      currency: 'USD',
      ...explicitGiftSender(),
      recipientName: 'Mira',
      recipientWhatsAppCountryCode: '+972',
      recipientWhatsAppNationalNumber: '525300002',
      recipientEmail: 'mira-paid@example.test',
      giftMessage: 'A private note',
      checkoutLocale: 'en',
      idempotencyKey: `gift-paid-${Date.now()}`,
    })
    const hosted = await attachHostedCheckoutToOrder(payload, buyer, checkout, { hypFetch: mockSignFetch() })

    const early = await fulfillCommerceOrderAfterSettlement(payload, checkout.orderReference)
    expect(early.outcome).toBe('skipped')

    await applyVerifiedPaymentSettlement({
      orderReference: checkout.orderReference,
      paymentId: hosted.paymentId,
      hypTransactionId: `gift-txn-${Date.now()}-${Math.random()}`,
      amountMinor: 11000,
      currency: 'USD',
    })

    const result = await fulfillCommerceOrderAfterSettlement(payload, checkout.orderReference)
    expect(result.outcome).toBe('gift_issued')
    if (result.outcome !== 'gift_issued') throw new Error('expected gift_issued')
    expect(result.issuedNow).toBe(true)

    const replay = await fulfillCommerceOrderAfterSettlement(payload, checkout.orderReference)
    expect(replay.outcome).toBe('gift_issued')
    if (replay.outcome === 'gift_issued') {
      expect(replay.voucherId).toBe(result.voucherId)
      expect(replay.issuedNow).toBe(false)
    }

    const order = (
      await payload.find({
        collection: ORDERS_COLLECTION,
        where: { orderReference: { equals: checkout.orderReference } },
        limit: 1,
        overrideAccess: true,
      })
    ).docs[0]!
    expect(order.fulfillmentStatus).toBe('fulfilled')

    const vouchers = await payload.find({
      collection: GIFT_VOUCHERS_COLLECTION,
      where: { relatedOrder: { equals: order.id } },
      limit: 5,
      overrideAccess: true,
    })
    expect(vouchers.totalDocs).toBe(1)
    const voucher = vouchers.docs[0]!
    expect(voucher.status).toBe('issued')
    expect(voucher.giftReference).toMatch(/^GF-/)
    expect(voucher.recipientWhatsappE164).toBe('+972525300002')
    // WhatsApp is not configured in tests → recorded, never thrown.
    expect(voucher.whatsappStatus).toBe('not_configured')

    const code = decryptGiftCode(voucher.codeCipher)!
    expect(hashGiftCode(code)).toBe(voucher.codeHash)

    const enrollments = await payload.count({
      collection: ENROLLMENTS_COLLECTION,
      where: { student: { equals: buyer.id } },
      overrideAccess: true,
    })
    expect(enrollments.totalDocs).toBe(0)

    const outbox = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: {
        or: [
          { eventReference: { equals: `gift_purchase_confirmation:${checkout.orderReference}` } },
          { eventReference: { equals: `gift_delivery:${voucher.id}` } },
          { eventReference: { equals: `order_confirmation:${checkout.orderReference}` } },
        ],
      },
      limit: 10,
      overrideAccess: true,
    })
    const types = outbox.docs.map((d) => d.notificationType).sort()
    expect(types).toEqual(['gift_purchase_confirmation'])
    expect(voucher.deliveryChannel).toBe('whatsapp')
    expect(voucher.recipientEmail ?? null).toBeNull()
    const confirmation = outbox.docs[0]?.payloadSummary as { deliveredViaEmail?: boolean; deliveredViaWhatsApp?: boolean }
    expect(confirmation.deliveredViaEmail).not.toBe(true)
    expect(confirmation.deliveredViaWhatsApp).not.toBe(true)
    expect(JSON.stringify(confirmation)).not.toContain('/gift/')
    expect(JSON.stringify(outbox.docs.map((d) => d.payloadSummary))).not.toContain(code)
  })

  it('issueGiftVoucherAfterPayment is idempotent per order (no re-issued code)', async () => {
    const buyer = await createStudent('issue-idem')
    const order = await payload.create({
      collection: ORDERS_COLLECTION,
      data: {
        orderReference: `TEST-GIFT-${Date.now()}`,
        student: buyer.id,
        orderStatus: 'confirmed',
        paymentStatus: 'paid',
        fulfillmentStatus: 'pending',
        currency: 'USD',
        subtotalMinor: 11000,
        discountMinor: 0,
        taxMinor: 0,
        totalMinor: 11000,
        items: [
          {
            giftProduct: paidGift.id,
            productType: 'gift_product',
            titleSnapshot: 'Paid online course gift',
            slugSnapshot: paidGift.slug,
            quantity: 1,
            unitPriceMinor: 11000,
            currency: 'USD',
            lineTotalMinor: 11000,
          },
        ],
      },
      overrideAccess: true,
      context: { commerceSystem: true },
    })

    const params = {
      orderId: order.id,
      orderReference: order.orderReference,
      giftProductId: paidGift.id,
      purchaserStudentId: buyer.id,
      recipientName: 'Mira',
      recipientWhatsappE164: '+972501234569',
      senderName: 'Gift Buyer',
      senderEmail: buyer.email,
      currency: 'USD' as const,
      amountMinor: 11000,
      fulfillmentMode: 'digital_course' as const,
    }

    const [a, b] = await Promise.all([
      issueGiftVoucherAfterPayment(payload, params),
      issueGiftVoucherAfterPayment(payload, params),
    ])
    const c = await issueGiftVoucherAfterPayment(payload, params)

    expect(new Set([a.voucherId, b.voucherId, c.voucherId]).size).toBe(1)
    expect([a.created, b.created, c.created].filter(Boolean).length).toBe(1)
    expect(c.created).toBe(false)
    expect(c.redemptionCodePlain).toBeNull()
    expect(c.giftPageTokenPlain).toBeNull()

    const created = a.created ? a : b
    expect(created.redemptionCodePlain).toMatch(/^SEHAM-/)

    const count = await payload.count({
      collection: GIFT_VOUCHERS_COLLECTION,
      where: { relatedOrder: { equals: order.id } },
      overrideAccess: true,
    })
    expect(count.totalDocs).toBe(1)

    const voucher = await payload.findByID({
      collection: GIFT_VOUCHERS_COLLECTION,
      id: created.voucherId,
      depth: 0,
      overrideAccess: true,
    })
    expect(voucher.giftTokenHash).toBe(hashGiftPageToken(created.giftPageTokenPlain!))
    expect(decryptGiftPageToken(voucher.giftTokenCipher)).toBe(created.giftPageTokenPlain)
    expect(voucher.codeHash).toBe(hashGiftCode(created.redemptionCodePlain!))
  })

  it('landing flow: preview hides code, reveal requires open, continue sets cookie, redeem-session enrolls', async () => {
    const buyer = await createStudent('landing-buyer')
    const order = await payload.create({
      collection: ORDERS_COLLECTION,
      data: {
        orderReference: `TEST-LAND-${Date.now()}`,
        student: buyer.id,
        orderStatus: 'confirmed',
        paymentStatus: 'paid',
        fulfillmentStatus: 'pending',
        currency: 'USD',
        subtotalMinor: 11000,
        discountMinor: 0,
        taxMinor: 0,
        totalMinor: 11000,
        items: [
          {
            giftProduct: paidGift.id,
            productType: 'gift_product',
            titleSnapshot: 'Paid online course gift',
            slugSnapshot: paidGift.slug,
            quantity: 1,
            unitPriceMinor: 11000,
            currency: 'USD',
            lineTotalMinor: 11000,
          },
        ],
      },
      overrideAccess: true,
      context: { commerceSystem: true },
    })
    const issued = await issueGiftVoucherAfterPayment(payload, {
      orderId: order.id,
      orderReference: order.orderReference,
      giftProductId: paidGift.id,
      purchaserStudentId: buyer.id,
      recipientName: 'Mira',
      recipientWhatsappE164: '+972501234570',
      senderName: 'Dana',
      senderEmail: buyer.email,
      message: 'Enjoy!',
      currency: 'USD',
      amountMinor: 11000,
      fulfillmentMode: 'digital_course',
    })
    const token = issued.giftPageTokenPlain!
    const code = issued.redemptionCodePlain!

    // Unknown / malformed links look identical and never 500.
    const bogus = await claimGET(publicPost('/api/academy/v1/gifts/claim/x', { method: 'GET' }), tokenParams('x'))
    expect(((await bogus.json()) as { gift: { state: string } }).gift.state).toBe('invalid')

    const preview = await claimGET(
      publicPost(`/api/academy/v1/gifts/claim/${token}?lang=en`, { method: 'GET' }),
      tokenParams(token),
    )
    const previewText = await preview.text()
    expect(preview.status).toBe(200)
    expect(previewText).not.toContain(code)
    const previewJson = JSON.parse(previewText) as { gift: { state: string; senderName: string; opened: boolean } }
    expect(previewJson.gift).toMatchObject({ state: 'ready', senderName: 'Dana', opened: false })

    // Reveal before open → blocked.
    const early = await claimRevealPOST(publicPost(`/api/academy/v1/gifts/claim/${token}/reveal`), tokenParams(token))
    expect(early.status).toBe(409)
    expect(((await early.json()) as { code: string }).code).toBe('not_opened')

    const opened = await claimOpenPOST(publicPost(`/api/academy/v1/gifts/claim/${token}/open`), tokenParams(token))
    expect(opened.status).toBe(200)

    const reveal = await claimRevealPOST(publicPost(`/api/academy/v1/gifts/claim/${token}/reveal`), tokenParams(token))
    expect(reveal.status).toBe(200)
    expect(((await reveal.json()) as { coupon: { code: string } }).coupon.code).toBe(code)

    const row = await payload.findByID({
      collection: GIFT_VOUCHERS_COLLECTION,
      id: issued.voucherId,
      depth: 0,
      overrideAccess: true,
    })
    expect(row.giftPageOpenedAt).toBeTruthy()
    expect(row.giftOpenedAt).toBeTruthy()
    expect(row.couponRevealedAt).toBeTruthy()

    // Continue → signed HttpOnly cookie; response body must not carry the code.
    const cont = await claimContinuePOST(publicPost(`/api/academy/v1/gifts/claim/${token}/continue?locale=en`), tokenParams(token))
    expect(cont.status).toBe(200)
    const contBody = await cont.text()
    expect(contBody).not.toContain(code)
    expect(JSON.parse(contBody)).toMatchObject({ continuePath: '/en/redeem-gift.html', redeemSession: true })
    const setCookie = cont.headers.get('set-cookie') ?? ''
    expect(setCookie).toContain('seham-gift-redeem=')
    expect(setCookie).toContain('HttpOnly')
    expect(setCookie).not.toContain(code)
    const giftCookie = setCookie.split(';')[0]!

    // Session probe works with only the gift cookie; redeeming requires a signed-in student.
    const probe = await redeemSessionGET(
      new Request('http://localhost/api/academy/v1/me/gifts/redeem-session?locale=en', {
        headers: { cookie: giftCookie },
      }),
    )
    const probeBody = (await probe.json()) as {
      session: boolean
      gift: { amountMinor: number | null; currency: string | null; displayPrice: string | null }
    }
    expect(probeBody.session).toBe(true)
    expect(probeBody.gift.amountMinor).toBe(11000)
    expect(probeBody.gift.currency).toBe('USD')
    expect(probeBody.gift.displayPrice).toBe('$110')
    expect(JSON.stringify(probeBody)).not.toContain(code)

    const recipient = await createStudent('landing-recipient')
    const studentCookie = await mintStudentSessionCookie(payload, { id: recipient.id, email: recipient.email })

    const noCookie = await redeemSessionPOST(
      new Request('http://localhost/api/academy/v1/me/gifts/redeem-session', {
        method: 'POST',
        headers: { cookie: studentCookie },
      }),
    )
    expect(noCookie.status).toBe(400)

    const redeemed = await redeemSessionPOST(
      new Request('http://localhost/api/academy/v1/me/gifts/redeem-session', {
        method: 'POST',
        headers: { cookie: `${studentCookie}; ${giftCookie}`, 'content-type': 'application/json' },
        body: '{}',
      }),
    )
    expect(redeemed.status).toBe(200)
    expect(await redeemed.text()).not.toContain(code)

    const enrollments = await payload.count({
      collection: ENROLLMENTS_COLLECTION,
      where: { student: { equals: recipient.id } },
      overrideAccess: true,
    })
    expect(enrollments.totalDocs).toBe(1)

    // Second use → already redeemed, and the landing page now reports it.
    const again = await redeemSessionPOST(
      new Request('http://localhost/api/academy/v1/me/gifts/redeem-session', {
        method: 'POST',
        headers: { cookie: `${studentCookie}; ${giftCookie}`, 'content-type': 'application/json' },
        body: '{}',
      }),
    )
    expect([409, 410]).toContain(again.status)

    const afterPreview = await claimGET(
      publicPost(`/api/academy/v1/gifts/claim/${token}`, { method: 'GET' }),
      tokenParams(token),
    )
    expect(((await afterPreview.json()) as { gift: { state: string } }).gift.state).toBe('already_redeemed')

    const afterReveal = await claimRevealPOST(publicPost(`/api/academy/v1/gifts/claim/${token}/reveal`), tokenParams(token))
    expect(afterReveal.status).toBe(409)
  })

  it('redeems digital course gift into enrollment (manual code)', async () => {
    const { redemptionCode } = await issueTestGiftVoucher(payload, {
      giftProductId: onlineGift.id,
      recipientEmail: 'recipient@example.test',
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    })

    const student = await createStudent('rcpt')
    const cookie = await mintStudentSessionCookie(payload, { id: student.id, email: student.email })

    const ok = await redeemPOST(
      new Request('http://localhost/api/academy/v1/me/gifts/redeem', {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ code: redemptionCode }),
      }),
    )
    expect(ok.status).toBe(200)

    const dup = await redeemPOST(
      new Request('http://localhost/api/academy/v1/me/gifts/redeem', {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ code: redemptionCode }),
      }),
    )
    expect(dup.status).toBe(409)
  })

  it('email channel issues only after payment and enqueues the gift email with the greeting', async () => {
    enableHypTestEnv()
    process.env.FRONTEND_URL = 'https://www.sehamlatino.co'
    resetEnvCacheForTests()
    const buyer = await createStudent('email-channel')
    const checkout = await createGiftCheckout(payload, buyer, {
      giftSlug: paidGift.slug,
      currency: 'USD',
      ...explicitGiftSender('email'),
      recipientName: 'Mira',
      recipientEmail: 'mira-email@example.test',
      recipientWhatsAppCountryCode: '+972',
      recipientWhatsAppNationalNumber: '501111111',
      giftMessage: 'كل سنة وإنت بخير',
      idempotencyKey: `gift-email-${Date.now()}`,
    })

    const early = await fulfillCommerceOrderAfterSettlement(payload, checkout.orderReference)
    expect(early.outcome).toBe('skipped')

    const hosted = await attachHostedCheckoutToOrder(payload, buyer, checkout, { hypFetch: mockSignFetch() })
    const txn = `gift-email-txn-${Date.now()}`
    const raw = `Id=${txn}&CCode=0&Amount=110&Coin=2&Order=${checkout.orderReference}`
    const verifyHypRedirect = vi.fn().mockResolvedValue({
      verified: true,
      outcome: 'paid' as const,
      ccode: '0',
      raw: 'CCode=0',
    })
    const paid = await confirmHypPaymentReturn(payload, raw, { verifyHypRedirect })
    expect(paid.paid).toBe(true)
    const duplicateCallback = await confirmHypPaymentReturn(payload, raw, { verifyHypRedirect })
    expect(duplicateCallback.paid).toBe(true)
    expect(duplicateCallback.alreadyConfirmed).toBe(true)
    expect(verifyHypRedirect).toHaveBeenCalledTimes(1)
    const result = await fulfillCommerceOrderAfterSettlement(payload, checkout.orderReference)
    expect(result.outcome).toBe('gift_issued')
    if (result.outcome !== 'gift_issued') throw new Error('expected gift_issued')

    const voucher = await payload.findByID({
      collection: GIFT_VOUCHERS_COLLECTION,
      id: result.voucherId,
      depth: 0,
      overrideAccess: true,
    })
    expect(voucher.deliveryChannel).toBe('email')
    expect(voucher.whatsappStatus).toBe('skipped')
    expect(voucher.recipientWhatsappE164 ?? '').toBe('')
    expect(voucher.senderEmail).toBe('explicit-sender@example.test')
    expect(voucher.senderPhoneE164).toBe('+972509998877')

    const outbox = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: {
        or: [
          { eventReference: { equals: `gift_delivery:${voucher.id}` } },
          { eventReference: { equals: `gift_purchase_confirmation:${checkout.orderReference}` } },
        ],
      },
      limit: 5,
      overrideAccess: true,
    })
    const delivery = outbox.docs.find((doc) => doc.notificationType === 'gift_delivery')
    const confirmation = outbox.docs.find((doc) => doc.notificationType === 'gift_purchase_confirmation')
    expect(delivery?.recipient).toBe('mira-email@example.test')
    expect(JSON.stringify(delivery?.payloadSummary)).toContain('كل سنة وإنت بخير')
    expect(JSON.stringify(delivery?.payloadSummary)).toContain('/gift/')
    const rendered = renderNotificationEmail('gift_delivery', 'en', delivery?.payloadSummary as Record<string, unknown>, {
      allowedOrigins: ['https://www.sehamlatino.co'],
    })
    expect(rendered.ok).toBe(true)
    if (!rendered.ok) throw new Error('gift email did not render')
    expect(rendered.email.html).toContain('https://www.sehamlatino.co/gift/')
    expect(rendered.email.text).toContain('https://www.sehamlatino.co/gift/')
    expect(rendered.email.html).not.toMatch(/SEHAM-[A-Z0-9]{5}-/)
    expect(rendered.email.text).not.toMatch(/SEHAM-[A-Z0-9]{5}-/)
    expect(confirmation?.recipient).toBe('explicit-sender@example.test')
    expect(JSON.stringify(confirmation?.payloadSummary)).not.toContain('/gift/')
    expect(JSON.stringify(confirmation?.payloadSummary)).not.toMatch(/SEHAM-/)
    expect((confirmation?.payloadSummary as { deliveredViaWhatsApp?: boolean }).deliveredViaWhatsApp).not.toBe(true)
    expect((confirmation?.payloadSummary as { deliveredViaEmail?: boolean }).deliveredViaEmail).toBe(true)
  })

  it('retries a failed WhatsApp send once, then does not send again after success', async () => {
    process.env.WHATSAPP_ACCESS_TOKEN = 'test-token'
    process.env.WHATSAPP_PHONE_NUMBER_ID = '123456'
    process.env.WHATSAPP_GIFT_TEMPLATE_NAME = 'seham_gift_delivery'
    process.env.WHATSAPP_GIFT_TEMPLATE_INCLUDES_MESSAGE = 'true'
    resetEnvCacheForTests()

    const buyer = await createStudent('wa-retry')
    const order = await payload.create({
      collection: ORDERS_COLLECTION,
      data: {
        orderReference: `TEST-WA-${Date.now()}`,
        student: buyer.id,
        orderStatus: 'confirmed',
        paymentStatus: 'paid',
        fulfillmentStatus: 'pending',
        currency: 'USD',
        subtotalMinor: 11000,
        discountMinor: 0,
        taxMinor: 0,
        totalMinor: 11000,
        customerSnapshot: {
          email: buyer.email,
          gift: { deliveryChannel: 'whatsapp', senderPhoneE164: '+972509998877' },
        },
        items: [
          {
            giftProduct: paidGift.id,
            productType: 'gift_product',
            titleSnapshot: 'Paid online course gift',
            slugSnapshot: paidGift.slug,
            quantity: 1,
            unitPriceMinor: 11000,
            currency: 'USD',
            lineTotalMinor: 11000,
          },
        ],
      },
      overrideAccess: true,
      context: { commerceSystem: true },
    })
    const issued = await issueGiftVoucherAfterPayment(payload, {
      orderId: order.id,
      orderReference: order.orderReference,
      giftProductId: paidGift.id,
      purchaserStudentId: buyer.id,
      recipientName: 'Mira',
      recipientWhatsappE164: '+972501234500',
      recipientEmail: 'should-not-email@example.test',
      senderName: 'Explicit Sender',
      senderEmail: 'explicit-sender@example.test',
      message: 'تهنئة خاصة',
      currency: 'USD',
      amountMinor: 11000,
      fulfillmentMode: 'digital_course',
    })

    let fail = true
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      if (fail) {
        return new Response(JSON.stringify({ error: { message: 'temporary outage' } }), { status: 500 })
      }
      return new Response(JSON.stringify({ messages: [{ id: 'wamid.retry' }] }), { status: 200 })
    })

    const failed = await deliverGiftWhatsApp(payload, issued.voucherId)
    expect(failed).toBe('failed')
    const afterFailure = await payload.findByID({
      collection: GIFT_VOUCHERS_COLLECTION,
      id: issued.voucherId,
      depth: 0,
      overrideAccess: true,
    })
    expect(afterFailure.whatsappStatus).toBe('failed')
    expect(afterFailure.whatsappAttemptCount).toBe(1)
    expect(afterFailure.whatsappNextAttemptAt).toBeTruthy()
    expect(afterFailure.whatsappError).toBeTruthy()
    expect(afterFailure.whatsappIdempotencyKey).toBe(`gift-wa:${issued.voucherId}`)
    const firstBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
      template: { components: { parameters: { text: string }[] }[] }
    }
    expect(firstBody.template.components[0]?.parameters.map((p) => p.text)).toContain('تهنئة خاصة')

    await payload.update({
      collection: GIFT_VOUCHERS_COLLECTION,
      id: issued.voucherId,
      overrideAccess: true,
      data: { whatsappNextAttemptAt: new Date(Date.now() - 1000).toISOString() },
    })
    fail = false
    const retried = await processDueGiftWhatsAppRetries(payload)
    expect(retried.sent).toBe(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)

    const again = await processDueGiftWhatsAppRetries(payload)
    expect(again.sent).toBe(0)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const delivered = await deliverGiftWhatsApp(payload, issued.voucherId, { retry: true })
    expect(delivered).toBe('sent')
    expect(fetchMock).toHaveBeenCalledTimes(2)

    const outbox = await payload.count({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: { eventReference: { equals: `gift_delivery:${issued.voucherId}` } },
      overrideAccess: true,
    })
    expect(outbox.totalDocs).toBe(0)
  })

  it('serves the gift page without demo names or a fixed code', async () => {
    const res = await giftPageGET(new Request('http://localhost/gift/demo-token'), {
      params: Promise.resolve({ token: 'demo-token' }),
    })
    const html = await res.text()
    expect(res.status).toBe(200)
    expect(html).not.toContain('ميرا')
    expect(html).not.toContain('دانا')
    expect(html).not.toContain('SEHAM-7K2M-9QPL')
    expect(html).toContain("$$('[data-f]').forEach")
    expect(html).not.toMatch(/[^$]\$\('\[data-f\]'\)\.forEach/)
    expect(html).toContain('busy=false')
    expect(html).toContain('/api/academy/v1/gifts/claim/')
    expect(html).toContain('demo-token')
    expect(res.headers.get('Referrer-Policy')).toBe('no-referrer')
    expect(res.headers.get('Cache-Control')).toContain('no-store')
  })

  it('reports an expired gift link and does not reveal a code', async () => {
    const buyer = await createStudent('expired-link')
    const order = await payload.create({
      collection: ORDERS_COLLECTION,
      data: {
        orderReference: `TEST-EXP-${Date.now()}`,
        student: buyer.id,
        orderStatus: 'confirmed',
        paymentStatus: 'paid',
        fulfillmentStatus: 'pending',
        currency: 'USD',
        subtotalMinor: 11000,
        discountMinor: 0,
        taxMinor: 0,
        totalMinor: 11000,
        items: [
          {
            giftProduct: paidGift.id,
            productType: 'gift_product',
            titleSnapshot: 'Paid online course gift',
            slugSnapshot: paidGift.slug,
            quantity: 1,
            unitPriceMinor: 11000,
            currency: 'USD',
            lineTotalMinor: 11000,
          },
        ],
      },
      overrideAccess: true,
      context: { commerceSystem: true },
    })
    const issued = await issueGiftVoucherAfterPayment(payload, {
      orderId: order.id,
      orderReference: order.orderReference,
      giftProductId: paidGift.id,
      purchaserStudentId: buyer.id,
      recipientName: 'Recipient',
      recipientWhatsappE164: '',
      recipientEmail: 'expired-recipient@example.test',
      senderName: 'Sender',
      senderEmail: buyer.email,
      currency: 'USD',
      amountMinor: 11000,
      fulfillmentMode: 'digital_course',
    })
    await payload.update({
      collection: GIFT_VOUCHERS_COLLECTION,
      id: issued.voucherId,
      overrideAccess: true,
      data: { expiresAt: new Date(Date.now() - 60_000).toISOString() },
    })
    const preview = await claimGET(
      publicPost(`/api/academy/v1/gifts/claim/${issued.giftPageTokenPlain}`, { method: 'GET' }),
      tokenParams(issued.giftPageTokenPlain!),
    )
    const body = (await preview.json()) as { gift: { state: string } }
    expect(body.gift.state).toBe('expired')
    const reveal = await claimRevealPOST(
      publicPost(`/api/academy/v1/gifts/claim/${issued.giftPageTokenPlain}/reveal`),
      tokenParams(issued.giftPageTokenPlain!),
    )
    expect(reveal.status).toBe(410)
  })

  it('redeems a private lesson gift into scheduling, not an online enrollment', async () => {
    const product = await payload.find({
      collection: GIFT_PRODUCTS_COLLECTION,
      where: { slug: { equals: 'private-lesson-gift' } },
      limit: 1,
      overrideAccess: true,
    })
    const giftProduct = product.docs[0]
    expect(giftProduct?.fulfillmentMode).toBe('manual_private')
    const issued = await issueTestGiftVoucher(payload, {
      giftProductId: giftProduct!.id,
      recipientEmail: 'private-recipient@example.test',
      recipientName: 'Recipient',
    })
    const student = await createStudent('private-redeem')
    const cookie = await mintStudentSessionCookie(payload, { id: student.id, email: student.email })
    const redeemed = await redeemPOST(
      new Request('http://localhost/api/academy/v1/me/gifts/redeem', {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ code: issued.redemptionCode }),
      }),
    )
    expect(redeemed.status).toBe(200)
    const body = (await redeemed.json()) as { redemption: { status: string; fulfillmentMode: string; courseSlug: string | null } }
    expect(body.redemption.fulfillmentMode).toBe('manual_private')
    expect(body.redemption.status).toBe('awaiting_scheduling')
    expect(body.redemption.courseSlug).toBeNull()
    const enrollments = await payload.count({
      collection: ENROLLMENTS_COLLECTION,
      where: { student: { equals: student.id } },
      overrideAccess: true,
    })
    expect(enrollments.totalDocs).toBe(0)
  })

  it('redeems an in-person course gift into scheduling, not an online enrollment', async () => {
    const product = await payload.find({
      collection: GIFT_PRODUCTS_COLLECTION,
      where: { slug: { equals: 'studio-course-gift' } },
      limit: 1,
      overrideAccess: true,
    })
    const giftProduct = product.docs[0]
    expect(giftProduct?.fulfillmentMode).toBe('manual_studio')
    const issued = await issueTestGiftVoucher(payload, {
      giftProductId: giftProduct!.id,
      recipientEmail: 'studio-recipient@example.test',
      recipientName: 'Recipient',
    })
    const student = await createStudent('studio-redeem')
    const cookie = await mintStudentSessionCookie(payload, { id: student.id, email: student.email })
    const redeemed = await redeemPOST(
      new Request('http://localhost/api/academy/v1/me/gifts/redeem', {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ code: issued.redemptionCode }),
      }),
    )
    expect(redeemed.status).toBe(200)
    const body = (await redeemed.json()) as { redemption: { status: string; fulfillmentMode: string } }
    expect(body.redemption.fulfillmentMode).toBe('manual_studio')
    expect(body.redemption.status).toBe('awaiting_scheduling')
  })

  it('reports an invalid gift link without revealing a code', async () => {
    const preview = await claimGET(
      publicPost('/api/academy/v1/gifts/claim/not-a-real-token', { method: 'GET' }),
      tokenParams('not-a-real-token'),
    )
    expect(preview.status).toBe(200)
    const body = (await preview.json()) as { gift: { state: string } }
    expect(body.gift.state).toBe('invalid')
    expect(JSON.stringify(body)).not.toMatch(/SEHAM-/)
  })

  it('keeps the manual redeem page available for older gift codes', async () => {
    const res = redeemGiftPageGET()
    const html = await res.text()
    expect(res.status).toBe(200)
    expect(html).toContain('data-gift-redeem-form')
    expect(html).toContain('academy-gift-redeem.js')
  })

  it('retries a failed gift email once, then does not send again after success', async () => {
    process.env.EMAIL_PROVIDER = 'resend'
    process.env.EMAIL_API_KEY = 're_test_gift_retry'
    process.env.EMAIL_FROM = 'Seham Latino <gifts@example.test>'
    process.env.FRONTEND_URL = 'https://www.sehamlatino.co'
    process.env.SERVER_URL = 'https://www.sehamlatino.co'
    resetEnvCacheForTests()

    const created = await payload.create({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      data: {
        eventReference: `gift_delivery:retry-${Date.now()}`,
        notificationType: 'gift_delivery',
        recipient: `retry-${Date.now()}@example.test`,
        locale: 'ar',
        status: 'queued',
        attemptCount: 0,
        payloadSummary: {
          recipientName: 'Recipient',
          senderName: 'Sender',
          giftMessage: 'كل سنة وإنت بخير',
          giftUrl: 'https://www.sehamlatino.co/gift/test-token',
        },
      },
      overrideAccess: true,
    })

    let fail = true
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (!url.includes('api.resend.com')) {
        return new Response('{}', { status: 404 })
      }
      if (fail) {
        return new Response(JSON.stringify({ message: 'temporary outage' }), { status: 500 })
      }
      return new Response(JSON.stringify({ id: 'email_retry_ok' }), { status: 200 })
    })

    const failed = await dispatchQueuedEmail(payload, created.id as number)
    expect(failed.status).toBe('failed')
    const afterFailure = await payload.findByID({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      id: created.id,
      overrideAccess: true,
    })
    expect(afterFailure.status).toBe('queued')
    expect(afterFailure.attemptCount).toBe(1)
    expect(JSON.stringify(afterFailure.payloadSummary)).toContain('كل سنة وإنت بخير')

    fail = false
    await payload.update({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      id: created.id,
      overrideAccess: true,
      data: { nextAttemptAt: new Date(Date.now() - 1000).toISOString() },
    })
    const sent = await dispatchQueuedEmail(payload, created.id as number)
    expect(sent.status).toBe('sent')

    const again = await dispatchQueuedEmail(payload, created.id as number)
    expect(again).toEqual({ status: 'skipped', reason: 'already_sent' })
    expect(fetchMock.mock.calls.filter((call) => String(call[0]).includes('api.resend.com'))).toHaveLength(2)
  })

  it('does not enqueue a second gift email when fulfillment is replayed', async () => {
    enableHypTestEnv()
    const buyer = await createStudent('email-replay')
    const checkout = await createGiftCheckout(payload, buyer, {
      giftSlug: paidGift.slug,
      currency: 'USD',
      ...explicitGiftSender('email'),
      recipientName: 'Recipient',
      recipientEmail: 'replay-recipient@example.test',
      giftMessage: 'مبروك',
      idempotencyKey: `gift-email-replay-${Date.now()}`,
    })
    const hosted = await attachHostedCheckoutToOrder(payload, buyer, checkout, { hypFetch: mockSignFetch() })
    await applyVerifiedPaymentSettlement({
      orderReference: checkout.orderReference,
      paymentId: hosted.paymentId,
      hypTransactionId: `gift-email-replay-txn-${Date.now()}`,
      amountMinor: 11000,
      currency: 'USD',
    })
    const first = await fulfillCommerceOrderAfterSettlement(payload, checkout.orderReference)
    expect(first.outcome).toBe('gift_issued')
    if (first.outcome !== 'gift_issued') throw new Error('expected gift_issued')
    const replay = await fulfillCommerceOrderAfterSettlement(payload, checkout.orderReference)
    expect(['gift_issued', 'already_fulfilled']).toContain(replay.outcome)

    const outbox = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: { eventReference: { equals: `gift_delivery:${first.voucherId}` } },
      limit: 5,
      overrideAccess: true,
    })
    expect(outbox.totalDocs).toBe(1)
    const vouchers = await payload.count({
      collection: GIFT_VOUCHERS_COLLECTION,
      where: { relatedOrder: { equals: first.orderId } },
      overrideAccess: true,
    })
    expect(vouchers.totalDocs).toBe(1)
  })

  it('issues private and in-person gifts after verified payment without online enrollment', async () => {
    enableHypTestEnv()
    const buyer = await createStudent('manual-buy')
    const modes = [
      { giftType: 'private_lesson' as const, fulfillmentMode: 'manual_private' as const, slug: `paid-private-gift-${Date.now()}` },
      { giftType: 'studio_course' as const, fulfillmentMode: 'manual_studio' as const, slug: `paid-studio-gift-${Date.now()}` },
    ]

    for (const mode of modes) {
      const product = (await payload.create({
        collection: GIFT_PRODUCTS_COLLECTION,
        data: {
          slug: mode.slug,
          giftType: mode.giftType,
          fulfillmentMode: mode.fulfillmentMode,
          sortOrder: 98,
          status: 'published',
          availability: { commercialReady: true, publicListing: false },
          pricing: [{ currency: 'USD', amountMinor: 11000, purchasable: true }],
          title: mode.slug,
        },
        overrideAccess: true,
      })) as GiftProduct

      const checkout = await createGiftCheckout(payload, buyer, {
        giftSlug: product.slug,
        currency: 'USD',
        ...explicitGiftSender('email'),
        recipientName: 'Recipient',
        recipientEmail: `${mode.fulfillmentMode}@example.test`,
        giftMessage: 'هدية خاصة',
        idempotencyKey: `gift-${mode.fulfillmentMode}-${Date.now()}`,
      })
      const hosted = await attachHostedCheckoutToOrder(payload, buyer, checkout, { hypFetch: mockSignFetch() })
      await applyVerifiedPaymentSettlement({
        orderReference: checkout.orderReference,
        paymentId: hosted.paymentId,
        hypTransactionId: `gift-${mode.fulfillmentMode}-txn-${Date.now()}`,
        amountMinor: 11000,
        currency: 'USD',
      })
      const issued = await fulfillCommerceOrderAfterSettlement(payload, checkout.orderReference)
      expect(issued.outcome).toBe('gift_issued')
      if (issued.outcome !== 'gift_issued') throw new Error('expected gift_issued')

      const voucher = await payload.findByID({
        collection: GIFT_VOUCHERS_COLLECTION,
        id: issued.voucherId,
        depth: 0,
        overrideAccess: true,
      })
      expect(voucher.fulfillmentMode).toBe(mode.fulfillmentMode)
      expect(voucher.status).toBe('issued')

      const recipient = await createStudent(`manual-${mode.fulfillmentMode}`)
      const cookie = await mintStudentSessionCookie(payload, { id: recipient.id, email: recipient.email })
      const code = decryptGiftCode(voucher.codeCipher)!
      const redeemed = await redeemPOST(
        new Request('http://localhost/api/academy/v1/me/gifts/redeem', {
          method: 'POST',
          headers: { cookie, 'content-type': 'application/json' },
          body: JSON.stringify({ code }),
        }),
      )
      expect(redeemed.status).toBe(200)
      const body = (await redeemed.json()) as { redemption: { status: string; fulfillmentMode: string } }
      expect(body.redemption.status).toBe('awaiting_scheduling')
      expect(body.redemption.fulfillmentMode).toBe(mode.fulfillmentMode)
      const enrollments = await payload.count({
        collection: ENROLLMENTS_COLLECTION,
        where: { student: { equals: recipient.id } },
        overrideAccess: true,
      })
      expect(enrollments.totalDocs).toBe(0)
    }
  })
})
