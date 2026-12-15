// @vitest-environment node
import config from '@/payload.config'
import { GET as claimGET } from '@/app/api/academy/v1/gifts/claim/[token]/route'
import { POST as claimContinuePOST } from '@/app/api/academy/v1/gifts/claim/[token]/continue/route'
import { POST as claimOpenPOST } from '@/app/api/academy/v1/gifts/claim/[token]/open/route'
import { POST as claimRevealPOST } from '@/app/api/academy/v1/gifts/claim/[token]/reveal/route'
import { GET as giftsGET } from '@/app/api/academy/v1/gifts/route'
import { POST as checkoutPOST } from '@/app/api/academy/v1/gifts/checkout/route'
import { POST as redeemPOST } from '@/app/api/academy/v1/me/gifts/redeem/route'
import {
  GET as redeemSessionGET,
  POST as redeemSessionPOST,
} from '@/app/api/academy/v1/me/gifts/redeem-session/route'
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
import { issueTestGiftVoucher } from '@/services/gift-redemption'
import { resetHypConfigCacheForTests } from '@/services/hyp'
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
          pricing: [{ currency: 'ILS', amountMinor: 33500, purchasable: false }],
          title: 'Online course gift',
        },
        overrideAccess: true,
      })) as GiftProduct)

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
    const body = (await res.json()) as { gifts: { slug: string }[] }
    expect(body.gifts.some((g) => g.slug === 'online-course-gift')).toBe(true)
  })

  it('rejects gift checkout for a product that is not commercially ready', async () => {
    enableHypTestEnv()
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
          recipientName: 'Mira',
          recipientWhatsAppCountryCode: '+972',
          recipientWhatsAppNationalNumber: '501234567',
        }),
      }),
    )
    expect([503, 403]).toContain(res.status)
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
      recipientName: 'Mira',
      recipientWhatsAppCountryCode: '+972',
      recipientWhatsAppNationalNumber: 'abc',
    })
    expect(badPhone.status).toBe(400)
  })

  it('creates a pending gift order with metadata, issues NO voucher before payment, and replays idempotently', async () => {
    enableHypTestEnv()
    const buyer = await createStudent('buy-pending')
    const key = `gift-pend-${Date.now()}`
    const body = {
      giftSlug: paidGift.slug,
      currency: 'USD' as const,
      recipientName: 'Mira',
      recipientWhatsAppCountryCode: '+972',
      recipientWhatsAppNationalNumber: '50 123 4567',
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
    expect(snapshot.gift?.recipientWhatsappE164).toBe('+972501234567')
    expect(snapshot.gift?.senderEmail).toBe(buyer.email)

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
      recipientName: 'Mira',
      recipientWhatsAppCountryCode: '+972',
      recipientWhatsAppNationalNumber: '501234568',
      recipientEmail: 'mira-paid@example.test',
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
    expect(voucher.recipientWhatsappE164).toBe('+972501234568')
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
    expect(types).toEqual(['gift_delivery', 'gift_purchase_confirmation'])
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
    const cont = await claimContinuePOST(publicPost(`/api/academy/v1/gifts/claim/${token}/continue`), tokenParams(token))
    expect(cont.status).toBe(200)
    const contBody = await cont.text()
    expect(contBody).not.toContain(code)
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
})
