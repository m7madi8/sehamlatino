// @vitest-environment node
import config from '@/payload.config'
import { POST as redeemPOST } from '@/app/api/academy/v1/me/gifts/redeem/route'
import {
  ENROLLMENTS_COLLECTION,
  GIFT_PRODUCTS_COLLECTION,
  GIFT_VOUCHERS_COLLECTION,
  STUDENTS_COLLECTION,
} from '@/lib/constants'
import { GiftRedemptionError, issueTestGiftVoucher, redeemGiftVoucher } from '@/services/gift-redemption'
import { getPayload, type Payload } from 'payload'
import { mintStudentSessionCookie } from '../helpers/student-session-cookie'

import { describe, it, beforeAll, expect } from 'vitest'

let payload: Payload

async function createStudent(label: string) {
  const email = `concurrency-${label}-${Date.now()}@example.test`.toLowerCase()
  return payload.create({
    collection: STUDENTS_COLLECTION,
    data: {
      firstName: 'Concurrency',
      lastName: label,
      email,
      password: 'SehamTest2026!',
      accountStatus: 'active',
    },
    overrideAccess: true,
  })
}

async function redeemViaHttp(studentId: number, email: string, code: string) {
  const cookie = await mintStudentSessionCookie(payload, { id: studentId, email })
  return redeemPOST(
    new Request('http://localhost/api/academy/v1/me/gifts/redeem', {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ code }),
    }),
  )
}

describe('Gift redemption concurrency (PostgreSQL)', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  async function issueOnlineGift() {
    const product = await payload.find({
      collection: GIFT_PRODUCTS_COLLECTION,
      where: { slug: { equals: 'online-course-gift' } },
      limit: 1,
      overrideAccess: true,
    })
    return issueTestGiftVoucher(payload, {
      giftProductId: product.docs[0]!.id,
      recipientEmail: 'conc@example.test',
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    })
  }

  for (const n of [2, 5, 10]) {
    it(`same student — ${n} parallel redeems → one success`, async () => {
      const { redemptionCode } = await issueOnlineGift()
      const student = await createStudent(`same-${n}`)
      const attempts = await Promise.all(
        Array.from({ length: n }, () => redeemViaHttp(student.id, student.email, redemptionCode)),
      )
      const statuses = attempts.map((r) => r.status)
      expect(statuses.filter((s) => s === 200).length).toBe(1)
      expect(statuses.filter((s) => s === 409).length).toBe(n - 1)

      const enrollments = await payload.find({
        collection: ENROLLMENTS_COLLECTION,
        where: { student: { equals: student.id }, source: { equals: 'gift' } },
        overrideAccess: true,
      })
      expect(enrollments.totalDocs).toBe(1)

      const voucher = await payload.find({
        collection: GIFT_VOUCHERS_COLLECTION,
        where: { codeHash: { equals: (await import('@/lib/gift-code')).hashGiftCode(redemptionCode) } },
        limit: 1,
        overrideAccess: true,
      })
      expect(voucher.docs[0]?.status).toBe('redeemed')
    })

    it(`different students — ${n} parallel redeems → one success`, async () => {
      const { redemptionCode } = await issueOnlineGift()
      const students = await Promise.all(
        Array.from({ length: n }, (_, i) => createStudent(`diff-${n}-${i}`)),
      )
      const attempts = await Promise.all(
        students.map((s) => redeemViaHttp(s.id, s.email, redemptionCode)),
      )
      expect(attempts.filter((r) => r.status === 200).length).toBe(1)
      expect(attempts.filter((r) => r.status === 409).length).toBe(n - 1)

      const enrollments = await payload.find({
        collection: ENROLLMENTS_COLLECTION,
        where: { source: { equals: 'gift' } },
        overrideAccess: true,
      })
      const giftEnrolls = enrollments.docs.filter((e) =>
        String(e.sourceReference).includes('gift-voucher'),
      )
      expect(giftEnrolls.length).toBeGreaterThanOrEqual(1)
      const voucher = await payload.find({
        collection: GIFT_VOUCHERS_COLLECTION,
        where: { codeHash: { equals: (await import('@/lib/gift-code')).hashGiftCode(redemptionCode) } },
        limit: 1,
        overrideAccess: true,
      })
      expect(voucher.docs[0]?.status).toBe('redeemed')
    })
  }

  it('rolls back voucher claim when enrollment step fails (test-only fault)', async () => {
    const { redemptionCode, voucherId } = await issueOnlineGift()
    const student = await createStudent('rollback')

    await expect(
      redeemGiftVoucher(payload, student, redemptionCode, new Date(), {
        testFailAfterClaim: true,
      }),
    ).rejects.toThrow('TEST_FAIL_AFTER_CLAIM')

    const voucher = await payload.findByID({
      collection: GIFT_VOUCHERS_COLLECTION,
      id: voucherId,
      overrideAccess: true,
    })
    expect(voucher.status).toBe('issued')

    const enrollments = await payload.find({
      collection: ENROLLMENTS_COLLECTION,
      where: { sourceReference: { equals: `gift-voucher-${voucherId}` } },
      overrideAccess: true,
    })
    expect(enrollments.totalDocs).toBe(0)
  })

  it('rejects with GiftRedemptionError semantics after duplicate', async () => {
    const { redemptionCode } = await issueOnlineGift()
    const student = await createStudent('dup-semantic')
    const first = await redeemGiftVoucher(payload, student, redemptionCode)
    expect(first.enrollmentId).toBeTruthy()

    await expect(redeemGiftVoucher(payload, student, redemptionCode)).rejects.toSatisfy((err: unknown) => {
      return err instanceof GiftRedemptionError && err.status === 409
    })
  })
})