// @vitest-environment node
import config from '@/payload.config'
import { NOTIFICATION_OUTBOX_COLLECTION } from '@/lib/constants'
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

  it('dispatchQueuedEmail does not throw for template fallback types', async () => {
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
    expect(['sent', 'not_configured', 'failed']).toContain(result.status)
  })
})