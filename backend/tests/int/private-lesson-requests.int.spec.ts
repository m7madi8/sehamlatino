// @vitest-environment node
import config from '@/payload.config'
import { GET as offeringsGET } from '@/app/api/academy/v1/private-lesson-offerings/route'
import { POST as requestsPOST } from '@/app/api/academy/v1/private-lesson-requests/route'
import {
  NOTIFICATION_OUTBOX_COLLECTION,
  PRIVATE_LESSON_OFFERINGS_COLLECTION,
  PRIVATE_LESSON_REQUESTS_COLLECTION,
  SECURITY_AUDIT_COLLECTION,
  STUDENTS_COLLECTION,
} from '@/lib/constants'
import { PRIVATE_LESSON_MAX_PRICE_MINOR } from '@/lib/private-lesson-constants'
import { assertPrivateLessonApprovedPriceMinor } from '@/lib/private-lesson-price'
import { normalizeEmail } from '@/lib/normalize-email'
import { getPayload, type Payload } from 'payload'
import {
  amendPrivateLessonApprovalSnapshot,
  approvePrivateLessonRequest,
  rejectPrivateLessonRequest,
  submitPrivateLessonRequest,
  transitionPrivateLessonRequest,
} from '@/services/private-lesson-requests'

import { beforeAll, describe, expect, it } from 'vitest'

let payload: Payload
let offeringSlug: string
let staffUser: { id: number; collection: 'users'; role: 'owner' }

function uniqueIp(): string {
  return `plr-test-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function postPrivateLessonRequest(body: Record<string, unknown>, extraHeaders: Record<string, string> = {}) {
  return requestsPOST(
    new Request('http://localhost/api/academy/v1/private-lesson-requests', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
        'X-Forwarded-For': uniqueIp(),
        ...extraHeaders,
      },
      body: JSON.stringify(body),
    }),
  )
}

async function seedOffering(slug: string, sessions: number) {
  const existing = await payload.find({
    collection: PRIVATE_LESSON_OFFERINGS_COLLECTION,
    where: { slug: { equals: slug } },
    limit: 1,
    overrideAccess: true,
  })
  if (existing.docs[0]) return existing.docs[0]

  const created = await payload.create({
    collection: PRIVATE_LESSON_OFFERINGS_COLLECTION,
    data: {
      slug,
      sessionCount: sessions,
      status: 'published',
      sortOrder: 10,
      title: `رزمة ${sessions} جلسات`,
      description: 'اختبار',
    },
    locale: 'ar',
    overrideAccess: true,
  })
  await payload.update({
    collection: PRIVATE_LESSON_OFFERINGS_COLLECTION,
    id: created.id,
    locale: 'en',
    data: { title: `${sessions} sessions package`, description: 'Test' },
    overrideAccess: true,
  })
  return created
}

async function submitMinimal(emailSuffix: string) {
  return submitPrivateLessonRequest(payload, {
    fullName: 'Test User',
    email: normalizeEmail(`${emailSuffix}@example.test`),
    whatsappCountryCode: '+972',
    whatsappNationalNumber: '501234567',
    offeringSlug,
    preferredLocale: 'ar',
  })
}

async function flowToApproved(requestId: number, price = 120_000) {
  await transitionPrivateLessonRequest(payload, requestId, 'under_review', staffUser.id)
  await transitionPrivateLessonRequest(payload, requestId, 'contacted', staffUser.id)
  await approvePrivateLessonRequest(payload, requestId, staffUser.id, {
    finalPriceMinor: price,
    currency: 'ILS',
    agreementDetails: 'Tuesdays',
  })
}

describe('Private lesson requests (Phase 2C / 2C.1)', { timeout: 120_000 }, () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const users = await payload.find({ collection: 'users', limit: 1, overrideAccess: true })
    const u = users.docs[0]
    if (!u) throw new Error('No staff user')
    staffUser = { id: u.id, collection: 'users', role: (u.role as 'owner') ?? 'owner' }

    offeringSlug = `plr-pack-${Date.now()}`
    await seedOffering(offeringSlug, 5)
  })

  it('lists published offerings without prices', async () => {
    const res = await offeringsGET(new Request('http://localhost/api/academy/v1/private-lesson-offerings?locale=en'))
    expect(res.status).toBe(200)
    const body = (await res.json()) as { offerings: { slug: string; title: string; sessionCount: number }[] }
    const row = body.offerings.find((o) => o.slug === offeringSlug)
    expect(row).toBeTruthy()
    expect(row).not.toHaveProperty('pricing')
    expect(row).not.toHaveProperty('finalPriceMinor')
  })

  it('creates request as guest via API', async () => {
    const idem = `idem-${Date.now()}`
    const res = await postPrivateLessonRequest(
      {
        fullName: 'سمية Test',
        email: normalizeEmail(`samiya-${Date.now()}@example.test`),
        whatsappCountryCode: '+972',
        whatsappNationalNumber: '501234567',
        offeringSlug,
        customerNotes: 'أفضل أوقات المساء',
      },
      { 'Idempotency-Key': idem },
    )
    expect(res.status).toBe(201)
    const body = (await res.json()) as { requestReference: string; message: string }
    expect(body.requestReference).toMatch(/^PLR-/)
    expect(JSON.stringify(body)).not.toMatch(/price|amountMinor/i)
  })

  it('rejects forbidden client pricing fields', async () => {
    const res = await postPrivateLessonRequest({
      fullName: 'X',
      email: normalizeEmail(`x-${Date.now()}@test.com`),
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      offeringSlug,
      finalPriceMinor: 100,
    })
    expect(res.status).toBe(400)
  })

  it('idempotency key prevents duplicate rows', async () => {
    const idem = `idem-dup-${Date.now()}`
    const email = normalizeEmail(`dup-${Date.now()}@example.test`)
    const input = {
      fullName: 'Dup Test',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '509876543',
      offeringSlug,
      preferredLocale: 'ar' as const,
      idempotencyKey: idem,
    }
    const a = await submitPrivateLessonRequest(payload, input)
    const b = await submitPrivateLessonRequest(payload, input)
    expect(a.requestReference).toBe(b.requestReference)
    const count = await payload.count({
      collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
      where: { requestReference: { equals: a.requestReference } },
      overrideAccess: true,
    })
    expect(count.totalDocs).toBe(1)
  })

  it('returns 409 when idempotency key reused with different body', async () => {
    const idem = `idem-mismatch-${Date.now()}`
    await submitPrivateLessonRequest(payload, {
      fullName: 'First',
      email: normalizeEmail(`first-${Date.now()}@example.test`),
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501111111',
      offeringSlug,
      preferredLocale: 'ar',
      idempotencyKey: idem,
    })
    const res = await postPrivateLessonRequest(
      {
        fullName: 'Different Name',
        email: normalizeEmail(`second-${Date.now()}@example.test`),
        whatsappCountryCode: '+972',
        whatsappNationalNumber: '502222222',
        offeringSlug,
      },
      { 'Idempotency-Key': idem },
    )
    expect(res.status).toBe(409)
    const errBody = (await res.json()) as { code?: string }
    expect(errBody.code).toBe('idempotency_conflict')
  })

  it('workflow: review → contacted → approve with price', async () => {
    const email = normalizeEmail(`flow-${Date.now()}@example.test`)
    const { requestReference } = await submitPrivateLessonRequest(payload, {
      fullName: 'Flow Test',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501112233',
      offeringSlug,
      preferredLocale: 'en',
    })
    const row = await payload.find({
      collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
      where: { requestReference: { equals: requestReference } },
      limit: 1,
      overrideAccess: true,
    })
    const id = row.docs[0]!.id

    await flowToApproved(id)

    const updated = await payload.findByID({
      collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
      id,
      overrideAccess: true,
    })
    expect(updated.status).toBe('approved')
    expect(updated.approvalSnapshot?.finalPriceMinor).toBe(120000)
    expect(updated.approvalSnapshot?.currency).toBe('ILS')

    const audits = await payload.find({
      collection: SECURITY_AUDIT_COLLECTION,
      where: {
        and: [
          { subjectType: { equals: 'private_lesson_request' } },
          { subjectId: { equals: String(id) } },
        ],
      },
      overrideAccess: true,
    })
    expect(audits.totalDocs).toBeGreaterThan(0)

    const outbox = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: { eventReference: { contains: requestReference } },
      overrideAccess: true,
    })
    expect(outbox.totalDocs).toBeGreaterThanOrEqual(2)
  })

  it('rejects invalid status transition', async () => {
    const { requestReference } = await submitMinimal(`bad-${Date.now()}`)
    const row = await payload.find({
      collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
      where: { requestReference: { equals: requestReference } },
      limit: 1,
      overrideAccess: true,
    })
    const id = row.docs[0]!.id
    await expect(transitionPrivateLessonRequest(payload, id, 'approved', staffUser.id)).rejects.toThrow()
  })

  it('blocks staff manual transition to paid', async () => {
    const { requestReference } = await submitMinimal(`paid-${Date.now()}`)
    const row = await payload.find({
      collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
      where: { requestReference: { equals: requestReference } },
      limit: 1,
      overrideAccess: true,
    })
    const id = row.docs[0]!.id
    await flowToApproved(id)
    await transitionPrivateLessonRequest(payload, id, 'payment_pending', staffUser.id)
    await expect(transitionPrivateLessonRequest(payload, id, 'paid', staffUser.id)).rejects.toThrow(
      /paid status requires verified payment/i,
    )
    await expect(
      payload.update({
        collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
        id,
        data: { status: 'paid' },
        user: staffUser,
        overrideAccess: true,
      }),
    ).rejects.toThrow()
  })

  it('rejects direct Payload price change after approve', async () => {
    const { requestReference } = await submitMinimal(`hook-${Date.now()}`)
    const row = await payload.find({
      collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
      where: { requestReference: { equals: requestReference } },
      limit: 1,
      overrideAccess: true,
    })
    const id = row.docs[0]!.id
    await flowToApproved(id, 100_000)

    await expect(
      payload.update({
        collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
        id,
        data: {
          approvalSnapshot: { finalPriceMinor: 50_000, currency: 'ILS' },
        },
        user: staffUser,
        overrideAccess: true,
      }),
    ).rejects.toThrow()

    const doc = await payload.findByID({
      collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
      id,
      overrideAccess: true,
    })
    expect(doc.approvalSnapshot?.finalPriceMinor).toBe(100_000)
  })

  it('allows amend via service with audit', async () => {
    const { requestReference } = await submitMinimal(`amend-${Date.now()}`)
    const row = await payload.find({
      collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
      where: { requestReference: { equals: requestReference } },
      limit: 1,
      overrideAccess: true,
    })
    const id = row.docs[0]!.id
    await flowToApproved(id, 80_000)

    await amendPrivateLessonApprovalSnapshot(payload, id, staffUser.id, {
      finalPriceMinor: 90_000,
      currency: 'ILS',
    })

    const doc = await payload.findByID({
      collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
      id,
      overrideAccess: true,
    })
    expect(doc.approvalSnapshot?.finalPriceMinor).toBe(90_000)

    const audits = await payload.find({
      collection: SECURITY_AUDIT_COLLECTION,
      where: {
        and: [{ event: { equals: 'private_lesson_request_approval_amended' } }, { subjectId: { equals: String(id) } }],
      },
      overrideAccess: true,
    })
    expect(audits.totalDocs).toBeGreaterThanOrEqual(1)
  })

  it('rejects fractional, zero, negative, and excessive prices', () => {
    expect(() => assertPrivateLessonApprovedPriceMinor(10.5)).toThrow()
    expect(() => assertPrivateLessonApprovedPriceMinor(0)).toThrow()
    expect(() => assertPrivateLessonApprovedPriceMinor(-100)).toThrow()
    expect(() => assertPrivateLessonApprovedPriceMinor(Number.NaN)).toThrow()
    expect(() => assertPrivateLessonApprovedPriceMinor(PRIVATE_LESSON_MAX_PRICE_MINOR + 1)).toThrow()
    expect(assertPrivateLessonApprovedPriceMinor(120_000)).toBe(120_000)
  })

  it('reject records customer reason and blocks internal notes from public API', async () => {
    const email = normalizeEmail(`rej-${Date.now()}@example.test`)
    const { requestReference } = await submitPrivateLessonRequest(payload, {
      fullName: 'Reject Me',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501334455',
      offeringSlug,
      preferredLocale: 'ar',
    })
    const row = await payload.find({
      collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
      where: { requestReference: { equals: requestReference } },
      limit: 1,
      overrideAccess: true,
    })
    const id = row.docs[0]!.id
    await rejectPrivateLessonRequest(payload, id, staffUser.id, {
      customerRejectionReason: 'لا يتوافق مع الجدول',
      internalNotesAppend: 'staff only note',
    })
    const updated = await payload.findByID({
      collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
      id,
      overrideAccess: true,
    })
    expect(updated.status).toBe('rejected')
    expect(updated.customerRejectionReason).toContain('الجدول')
    expect(updated.internalNotes).toContain('staff only')

    const res = await offeringsGET(new Request('http://localhost/api/academy/v1/private-lesson-offerings'))
    const text = await res.text()
    expect(text).not.toContain('staff only')
  })

  it('links existing student by email without creating profile', async () => {
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Link',
        lastName: 'Test',
        email: normalizeEmail(`link-plr-${Date.now()}@example.test`),
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const { requestReference } = await submitPrivateLessonRequest(payload, {
      fullName: 'Link Test',
      email: student.email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501445566',
      offeringSlug,
      preferredLocale: 'ar',
    })
    const row = await payload.find({
      collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
      where: { requestReference: { equals: requestReference } },
      limit: 1,
      overrideAccess: true,
    })
    const linked = row.docs[0]?.linkedStudent
    const linkedId = typeof linked === 'object' ? linked?.id : linked
    expect(linkedId).toBe(student.id)
  })

  it('concurrent idempotent submits yield one row', async () => {
    const idem = `idem-race-${Date.now()}`
    const email = normalizeEmail(`race-${Date.now()}@example.test`)
    const input = {
      fullName: 'Race',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '503333333',
      offeringSlug,
      preferredLocale: 'ar' as const,
      idempotencyKey: idem,
    }
    const results = await Promise.all([
      submitPrivateLessonRequest(payload, input),
      submitPrivateLessonRequest(payload, input),
    ])
    expect(results[0].requestReference).toBe(results[1].requestReference)
    const count = await payload.count({
      collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
      where: { idempotencyKey: { equals: idem } },
      overrideAccess: true,
    })
    expect(count.totalDocs).toBe(1)
  })

  it('concurrent approve yields one approved price and one approval outbox row', async () => {
    const { requestReference } = await submitMinimal(`concurrent-${Date.now()}`)
    const row = await payload.find({
      collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
      where: { requestReference: { equals: requestReference } },
      limit: 1,
      overrideAccess: true,
    })
    const id = row.docs[0]!.id
    await transitionPrivateLessonRequest(payload, id, 'under_review', staffUser.id)
    await transitionPrivateLessonRequest(payload, id, 'contacted', staffUser.id)

    const results = await Promise.allSettled([
      approvePrivateLessonRequest(payload, id, staffUser.id, {
        finalPriceMinor: 111_000,
        currency: 'ILS',
      }),
      approvePrivateLessonRequest(payload, id, staffUser.id, {
        finalPriceMinor: 222_000,
        currency: 'ILS',
      }),
    ])

    const ok = results.filter((r) => r.status === 'fulfilled').length
    const failed = results.filter((r) => r.status === 'rejected').length
    expect(ok).toBe(1)
    expect(failed).toBe(1)

    const doc = await payload.findByID({
      collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
      id,
      overrideAccess: true,
    })
    expect(doc.status).toBe('approved')
    const price = doc.approvalSnapshot?.finalPriceMinor
    expect(price === 111_000 || price === 222_000).toBe(true)

    const approvedOutbox = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: {
        and: [
          { eventReference: { contains: requestReference } },
          { notificationType: { equals: 'private_lesson_request_approved' } },
        ],
      },
      overrideAccess: true,
    })
    expect(approvedOutbox.totalDocs).toBe(1)
  })
})