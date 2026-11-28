// @vitest-environment node
import config from '@/payload.config'
import { GET as giftsGET } from '@/app/api/academy/v1/gifts/route'
import { POST as checkoutPOST } from '@/app/api/academy/v1/gifts/checkout/route'
import { POST as redeemPOST } from '@/app/api/academy/v1/me/gifts/redeem/route'
import { COURSES_COLLECTION, GIFT_PRODUCTS_COLLECTION } from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import { issueTestGiftVoucher } from '@/services/gift-redemption'
import { getPayload, type Payload } from 'payload'
import { mintStudentSessionCookie } from '../helpers/student-session-cookie'

import { describe, it, beforeAll, expect } from 'vitest'

let payload: Payload

describe('Gift commerce & redemption (Phase 11)', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const existing = await payload.find({
      collection: GIFT_PRODUCTS_COLLECTION,
      where: { slug: { equals: 'online-course-gift' } },
      limit: 1,
      overrideAccess: true,
    })
    if (!existing.docs[0]) {
      const course = await payload.find({
        collection: COURSES_COLLECTION,
        where: { slug: { equals: 'bachata-lady-style' } },
        limit: 1,
        overrideAccess: true,
      })
      await payload.create({
        collection: GIFT_PRODUCTS_COLLECTION,
        data: {
          slug: 'online-course-gift',
          giftType: 'online_course',
          modalProgramValue: 'online-course',
          fulfillmentMode: 'digital_course',
          sortOrder: 3,
          status: 'published',
          relatedCourse: course.docs[0]!.id,
          availability: { commercialReady: false, publicListing: true },
          pricing: [{ currency: 'ILS', amountMinor: 33500, purchasable: false }],
          title: 'Online course gift',
        },
        overrideAccess: true,
      })
    }
  })

  it('lists published gift products', async () => {
    const res = await giftsGET(new Request('http://localhost/api/academy/v1/gifts?locale=en'))
    expect(res.status).toBe(200)
    const body = (await res.json()) as { gifts: { slug: string }[] }
    expect(body.gifts.some((g) => g.slug === 'online-course-gift')).toBe(true)
  })

  it('rejects gift checkout while payments disabled', async () => {
    const email = normalizeEmail(`gift-buy-${Date.now()}@example.test`)
    const student = await payload.create({
      collection: 'students',
      data: {
        firstName: 'Gift',
        lastName: 'Buyer',
        email,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const cookie = await mintStudentSessionCookie(payload, { id: student.id, email })
    const res = await checkoutPOST(
      new Request('http://localhost/api/academy/v1/gifts/checkout', {
        method: 'POST',
        headers: {
          cookie,
          'content-type': 'application/json',
          'Idempotency-Key': `gift-${Date.now()}`,
        },
        body: JSON.stringify({ giftSlug: 'online-course-gift', currency: 'ILS' }),
      }),
    )
    expect([503, 403]).toContain(res.status)
  })

  it('redeems digital course gift into enrollment', async () => {
    const product = await payload.find({
      collection: GIFT_PRODUCTS_COLLECTION,
      where: { slug: { equals: 'online-course-gift' } },
      limit: 1,
      overrideAccess: true,
    })
    const { redemptionCode } = await issueTestGiftVoucher(payload, {
      giftProductId: product.docs[0]!.id,
      recipientEmail: 'recipient@example.test',
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    })

    const email = normalizeEmail(`gift-rcpt-${Date.now()}@example.test`)
    const student = await payload.create({
      collection: 'students',
      data: {
        firstName: 'Recipient',
        lastName: 'Student',
        email,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const cookie = await mintStudentSessionCookie(payload, { id: student.id, email })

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