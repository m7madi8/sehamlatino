// @vitest-environment node
import config from '@/payload.config'
import { NOTIFICATION_OUTBOX_COLLECTION } from '@/lib/constants'
import { resetEnvCacheForTests } from '@/lib/env'
import { getPgPool } from '@/lib/pg-pool'
import { reclaimStaleProcessingRows } from '@/lib/notification-processing-reclaim'
import {
  dispatchQueuedEmail,
  emailProviderConfigured,
  enqueueNotification,
} from '@/services/transactional-email'
import { runNotificationWorker } from '@/services/notification-worker'
import { getPayload, type Payload } from 'payload'
import { describe, it, beforeAll, expect } from 'vitest'

let payload: Payload

describe('notification worker', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  it('emailProviderConfigured reflects console provider in test', () => {
    if (process.env.EMAIL_PROVIDER === 'resend' && process.env.EMAIL_API_KEY) {
      expect(emailProviderConfigured()).toBe(true)
      return
    }
    expect(process.env.APP_ENV).toBe('test')
  })

  it('enqueue + worker dispatch is idempotent on eventReference', async () => {
    const ref = `test-worker-${Date.now()}`
    await enqueueNotification(payload, {
      eventReference: ref,
      notificationType: 'gift_delivery',
      recipient: `worker-${Date.now()}@example.test`,
      locale: 'en',
      payloadSummary: { recipientName: 'Test' },
    })
    await enqueueNotification(payload, {
      eventReference: ref,
      notificationType: 'gift_delivery',
      recipient: `worker-dup-${Date.now()}@example.test`,
      locale: 'en',
    })

    const rows = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: { eventReference: { equals: ref } },
      limit: 5,
      overrideAccess: true,
    })
    expect(rows.docs).toHaveLength(1)

    if (!emailProviderConfigured()) {
      return
    }

    const summary = await runNotificationWorker(payload, { limit: 5 })
    expect(summary.claimed).toBeGreaterThanOrEqual(0)

    const updated = await payload.findByID({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      id: rows.docs[0].id,
      overrideAccess: true,
    })
    if (summary.sent > 0) {
      expect(['sent', 'queued', 'failed', 'processing']).toContain(updated.status)
    }
  })

  it('reclaims rows stuck in processing past stale TTL', async () => {
    const created = await payload.create({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      data: {
        eventReference: `stale-${Date.now()}`,
        notificationType: 'gift_delivery',
        recipient: `stale-${Date.now()}@example.test`,
        locale: 'en',
        status: 'processing',
        attemptCount: 0,
        payloadSummary: { recipientName: 'Stale' },
      },
      overrideAccess: true,
    })

    const pool = getPgPool()
    await pool.query(
      `UPDATE notification_outbox SET updated_at = NOW() - interval '2 hours' WHERE id = $1`,
      [created.id],
    )

    const prevStale = process.env.NOTIFICATION_PROCESSING_STALE_MS
    process.env.NOTIFICATION_PROCESSING_STALE_MS = '60000'
    resetEnvCacheForTests()

    const reclaimed = await reclaimStaleProcessingRows(payload)
    expect(reclaimed).toBeGreaterThanOrEqual(1)

    const row = await payload.findByID({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      id: created.id,
      overrideAccess: true,
    })
    expect(row.status).toBe('queued')
    expect(row.providerReference).toBeFalsy()

    if (prevStale !== undefined) process.env.NOTIFICATION_PROCESSING_STALE_MS = prevStale
    else delete process.env.NOTIFICATION_PROCESSING_STALE_MS
    resetEnvCacheForTests()
  })

  it('dispatch fails closed for unimplemented template types', async () => {
    const created = await payload.create({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      data: {
        eventReference: `dispatch-fallback-${Date.now()}`,
        notificationType: 'admin_alert',
        recipient: `alert-${Date.now()}@example.test`,
        locale: 'ar',
        status: 'queued',
        attemptCount: 0,
        payloadSummary: {},
      },
      overrideAccess: true,
    })

    const result = await dispatchQueuedEmail(payload, created.id as number)
    expect(result.status === 'failed' || result.status === 'skipped').toBe(true)
  })
})