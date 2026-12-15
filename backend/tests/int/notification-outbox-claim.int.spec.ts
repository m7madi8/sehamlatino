// @vitest-environment node
import config from '@/payload.config'
import {
  NOTIFICATION_OUTBOX_COLLECTION,
  PRIVATE_LESSON_OFFERINGS_COLLECTION,
  PRIVATE_LESSON_REQUESTS_COLLECTION,
} from '@/lib/constants'
import { patchOutboxIfClaimHeld } from '@/lib/notification-outbox-claim'
import { resetEnvCacheForTests } from '@/lib/env'
import { getPgPool } from '@/lib/pg-pool'
import { dispatchQueuedEmail, enqueueNotification } from '@/services/transactional-email'
import { reconcilePrivateLessonReceivedNotifications } from '@/services/notification-reconciliation'
import { claimNotificationBatch } from '@/services/notification-worker'
import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

let payload: Payload
let offeringId: number

describe('notification outbox claim ownership', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const slug = `claim-recon-${Date.now()}`
    const offering = await payload.create({
      collection: PRIVATE_LESSON_OFFERINGS_COLLECTION,
      data: {
        slug,
        sessionCount: 4,
        status: 'published',
        sortOrder: 9,
        title: 'حزمة',
        description: 'اختبار',
      },
      locale: 'ar',
      overrideAccess: true,
    })
    offeringId = offering.id
  })

  it('worker claim allows dispatch to complete as sent (console)', async () => {
    const prevProvider = process.env.EMAIL_PROVIDER
    const prevFrom = process.env.EMAIL_FROM
    const prevApp = process.env.APP_ENV
    process.env.EMAIL_PROVIDER = 'console'
    process.env.EMAIL_FROM = 'Seham Latino <seham@sehamlatino.co>'
    process.env.APP_ENV = 'test'
    resetEnvCacheForTests()

    const ref = `claim-send-${Date.now()}`
    await enqueueNotification(payload, {
      eventReference: ref,
      notificationType: 'gift_delivery',
      recipient: `claim-${Date.now()}@example.test`,
      locale: 'en',
      payloadSummary: { recipientName: 'Claim' },
    })

    const rows = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: { eventReference: { equals: ref } },
      limit: 1,
      overrideAccess: true,
    })
    const rowId = rows.docs[0]!.id as number
    const pool = getPgPool()
    await pool.query(`UPDATE notification_outbox SET created_at = '2000-01-01' WHERE id = $1`, [rowId])

    const claimed = await claimNotificationBatch('spec-worker', 20)
    const mine = claimed.find((c) => c.id === rowId)
    expect(mine?.claimToken).toBeTruthy()

    const withoutToken = await dispatchQueuedEmail(payload, rowId)
    expect(withoutToken).toEqual({ status: 'skipped', reason: 'still_processing' })

    const result = await dispatchQueuedEmail(payload, rowId, { claimToken: mine!.claimToken })
    expect(result.status).toBe('sent')

    const final = await payload.findByID({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      id: rowId,
      overrideAccess: true,
    })
    expect(final.status).toBe('sent')
    expect(final.providerReference).toBe('console-accepted')

    if (prevProvider !== undefined) process.env.EMAIL_PROVIDER = prevProvider
    else delete process.env.EMAIL_PROVIDER
    if (prevFrom !== undefined) process.env.EMAIL_FROM = prevFrom
    else delete process.env.EMAIL_FROM
    if (prevApp !== undefined) process.env.APP_ENV = prevApp
    resetEnvCacheForTests()
  })

  it('drops stale worker finalize after reclaim (claim_lost)', async () => {
    const prevProvider = process.env.EMAIL_PROVIDER
    const prevFrom = process.env.EMAIL_FROM
    process.env.EMAIL_PROVIDER = 'console'
    process.env.EMAIL_FROM = 'Seham Latino <seham@sehamlatino.co>'
    process.env.APP_ENV = 'test'
    resetEnvCacheForTests()

    const ref = `claim-lost-${Date.now()}`
    await enqueueNotification(payload, {
      eventReference: ref,
      notificationType: 'gift_delivery',
      recipient: `lost-${Date.now()}@example.test`,
      locale: 'en',
      payloadSummary: { recipientName: 'Lost' },
    })
    const rows = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: { eventReference: { equals: ref } },
      limit: 1,
      overrideAccess: true,
    })
    const rowId = rows.docs[0]!.id as number
    const pool = getPgPool()
    await pool.query(`UPDATE notification_outbox SET created_at = '2000-01-01' WHERE id = $1`, [rowId])

    const claimed = await claimNotificationBatch('old-worker', 20)
    const oldToken = claimed.find((c) => c.id === rowId)?.claimToken
    expect(oldToken).toBeTruthy()

    await pool.query(
      `UPDATE notification_outbox SET status = 'queued', provider_reference = NULL WHERE id = $1`,
      [rowId],
    )

    const patched = await patchOutboxIfClaimHeld(rowId, oldToken!, {
      status: 'sent',
      providerReference: 'should-not-apply',
      sentAt: new Date().toISOString(),
      attemptCount: 1,
      failureReason: null,
    })
    expect(patched).toBe(false)

    const row = await payload.findByID({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      id: rowId,
      overrideAccess: true,
    })
    expect(row.status).toBe('queued')
    expect(row.providerReference).toBeFalsy()

    if (prevProvider !== undefined) process.env.EMAIL_PROVIDER = prevProvider
    else delete process.env.EMAIL_PROVIDER
    if (prevFrom !== undefined) process.env.EMAIL_FROM = prevFrom
    else delete process.env.EMAIL_FROM
    resetEnvCacheForTests()
  })

  it('reconcile backfills missing private lesson received outbox without client resubmit', async () => {
    const requestReference = `PLR-RECON-${Date.now()}`
  const email = `plr-recon-${Date.now()}@example.test`

    await payload.create({
      collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
      data: {
        requestReference,
        status: 'new',
        fullName: 'Reconcile Test',
        email,
        whatsappCountryCode: '+972',
        whatsappNationalNumber: '501234567',
        whatsappE164: '+972501234567',
        preferredLocale: 'en',
        offering: offeringId,
        offeringSnapshot: {
          offeringId,
          slug: 'claim-recon',
          title: 'Package A',
          sessionCount: 4,
          snapshottedAt: new Date().toISOString(),
        },
        statusHistory: [
          {
            fromStatus: null,
            toStatus: 'new',
            changedAt: new Date().toISOString(),
            actorId: null,
            note: 'test',
          },
        ],
      },
      overrideAccess: true,
      context: { privateLessonSystem: true },
    })

    const repaired = await reconcilePrivateLessonReceivedNotifications(payload, { limit: 50 })
    expect(repaired).toBeGreaterThanOrEqual(1)

    const outbox = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: {
        eventReference: {
          equals: `private_lesson_request_received:${requestReference}:received`,
        },
      },
      limit: 1,
      overrideAccess: true,
    })
    expect(outbox.docs[0]?.recipient).toBe(email)
    expect(outbox.docs[0]?.locale).toBe('en')
  })
})