// @vitest-environment node
import config from '@/payload.config'
import { NOTIFICATION_OUTBOX_COLLECTION } from '@/lib/constants'
import { runNotificationWorkerKick, scheduleNotificationWorkerKick } from '@/lib/notification-worker-kick'
import { enqueueNotification, emailProviderConfigured } from '@/services/transactional-email'
import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it, vi } from 'vitest'

let payload: Payload

describe('notification worker kick after enqueue', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  it('scheduleNotificationWorkerKick is a no-op in test env (no after() scope)', () => {
    expect(() => scheduleNotificationWorkerKick(payload)).not.toThrow()
  })

  it('enqueue does not call kick when provider is not configured', async () => {
    const kickSpy = vi.spyOn(await import('@/lib/notification-worker-kick'), 'scheduleNotificationWorkerKick')
    const prevProvider = process.env.EMAIL_PROVIDER
    const prevKey = process.env.EMAIL_API_KEY
    const prevFrom = process.env.EMAIL_FROM
    process.env.EMAIL_PROVIDER = 'resend'
    process.env.EMAIL_API_KEY = ''
    process.env.EMAIL_FROM = ''

    const { resetEnvCacheForTests } = await import('@/lib/env')
    resetEnvCacheForTests()

    try {
      const ref = `kick-not-configured-${Date.now()}`
      await enqueueNotification(payload, {
        eventReference: ref,
        notificationType: 'gift_delivery',
        recipient: `kick-nc-${Date.now()}@example.test`,
        locale: 'en',
        payloadSummary: { recipientName: 'Test' },
      })
      const row = await payload.find({
        collection: NOTIFICATION_OUTBOX_COLLECTION,
        where: { eventReference: { equals: ref } },
        limit: 1,
        overrideAccess: true,
      })
      expect(row.docs[0]?.status).toBe('not_configured')
      expect(kickSpy).not.toHaveBeenCalled()
    } finally {
      process.env.EMAIL_PROVIDER = prevProvider
      process.env.EMAIL_API_KEY = prevKey
      process.env.EMAIL_FROM = prevFrom
      resetEnvCacheForTests()
      kickSpy.mockRestore()
    }
  })

  it('runNotificationWorkerKick invokes the same worker as cron', async () => {
    if (!emailProviderConfigured()) {
      return
    }

    const workerMod = await import('@/services/notification-worker')
    const spy = vi.spyOn(workerMod, 'runNotificationWorker').mockResolvedValue({
      claimed: 0,
      sent: 0,
      failed: 0,
      notConfigured: 0,
      skipped: 0,
    })

    try {
      const summary = await runNotificationWorkerKick(payload)
      expect(summary).toEqual({
        claimed: 0,
        sent: 0,
        failed: 0,
        notConfigured: 0,
        skipped: 0,
      })
      expect(spy).toHaveBeenCalledWith(
        payload,
        expect.objectContaining({ workerId: 'enqueue-kick' }),
      )
    } finally {
      spy.mockRestore()
    }
  })

  it('enqueue schedules kick when a queued row is created', async () => {
    if (!emailProviderConfigured()) {
      return
    }

    const kickSpy = vi.spyOn(await import('@/lib/notification-worker-kick'), 'scheduleNotificationWorkerKick')
    try {
      const ref = `kick-scheduled-${Date.now()}`
      await enqueueNotification(payload, {
        eventReference: ref,
        notificationType: 'gift_delivery',
        recipient: `kick-sched-${Date.now()}@example.test`,
        locale: 'en',
        payloadSummary: { recipientName: 'Sched' },
      })
      expect(kickSpy).toHaveBeenCalledTimes(1)
      expect(kickSpy).toHaveBeenCalledWith(payload)
    } finally {
      kickSpy.mockRestore()
    }
  })
})