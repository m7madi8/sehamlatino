// @vitest-environment node
import config from '@/payload.config'
import { NOTIFICATION_OUTBOX_COLLECTION } from '@/lib/constants'
import { resetEnvCacheForTests } from '@/lib/env'
import { getPgPool } from '@/lib/pg-pool'
import { reclaimStaleProcessingRows } from '@/lib/notification-processing-reclaim'
import { enqueueNotification } from '@/services/transactional-email'
import { claimNotificationBatch } from '@/services/notification-worker'
import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const { sendViaResendMock } = vi.hoisted(() => ({
  sendViaResendMock: vi.fn(),
}))

vi.mock('@/services/email-providers/resend', () => ({
  sendViaResend: sendViaResendMock,
  sanitizeProviderReason: (reason: string) => reason,
}))

const { dispatchQueuedEmail } = await import('@/services/transactional-email')

let payload: Payload

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

describe('notification lease vs stale reclaim', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  it('lease renewal prevents reclaim while provider send exceeds stale window', async () => {
    const prevProvider = process.env.EMAIL_PROVIDER
    const prevKey = process.env.EMAIL_API_KEY
    const prevFrom = process.env.EMAIL_FROM
    const prevStale = process.env.NOTIFICATION_PROCESSING_STALE_MS
    const prevRenew = process.env.NOTIFICATION_LEASE_RENEWAL_MS

    process.env.EMAIL_PROVIDER = 'resend'
    process.env.EMAIL_API_KEY = 're_test_mock'
    process.env.EMAIL_FROM = 'Seham Latino <seham@sehamlatino.co>'
    process.env.NOTIFICATION_PROCESSING_STALE_MS = '800'
    process.env.NOTIFICATION_LEASE_RENEWAL_MS = '200'
    resetEnvCacheForTests()

    sendViaResendMock.mockImplementation(async () => {
      await sleep(1_500)
      return { acceptance: 'accepted' as const, id: 'msg-mock-slow' }
    })

    const ref = `lease-slow-${Date.now()}`
    await enqueueNotification(payload, {
      eventReference: ref,
      notificationType: 'gift_delivery',
      recipient: `lease-slow-${Date.now()}@example.test`,
      locale: 'en',
      payloadSummary: { recipientName: 'Slow' },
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

    const claimed = await claimNotificationBatch('lease-worker', 30)
    const mine = claimed.find((c) => c.id === rowId)
    expect(mine?.claimToken).toBeTruthy()

    const dispatchPromise = dispatchQueuedEmail(payload, rowId, { claimToken: mine!.claimToken })

    await sleep(900)
    await reclaimStaleProcessingRows(payload)

    const midRow = await payload.findByID({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      id: rowId,
      overrideAccess: true,
    })
    expect(midRow.status).toBe('processing')
    expect(midRow.providerReference).toBe(mine!.claimToken)

    const secondClaim = await claimNotificationBatch('other-worker', 30)
    expect(secondClaim.some((c) => c.id === rowId)).toBe(false)

    const result = await dispatchPromise
    expect(result.status).toBe('sent')
    expect(sendViaResendMock).toHaveBeenCalledTimes(1)

    if (prevProvider !== undefined) process.env.EMAIL_PROVIDER = prevProvider
    else delete process.env.EMAIL_PROVIDER
    if (prevKey !== undefined) process.env.EMAIL_API_KEY = prevKey
    else delete process.env.EMAIL_API_KEY
    if (prevFrom !== undefined) process.env.EMAIL_FROM = prevFrom
    else delete process.env.EMAIL_FROM
    if (prevStale !== undefined) process.env.NOTIFICATION_PROCESSING_STALE_MS = prevStale
    else delete process.env.NOTIFICATION_PROCESSING_STALE_MS
    if (prevRenew !== undefined) process.env.NOTIFICATION_LEASE_RENEWAL_MS = prevRenew
    else delete process.env.NOTIFICATION_LEASE_RENEWAL_MS
    resetEnvCacheForTests()
    sendViaResendMock.mockReset()
  })

  it('stale worker does not send after reclaim steals the row', async () => {
    const prevProvider = process.env.EMAIL_PROVIDER
    const prevKey = process.env.EMAIL_API_KEY
    const prevFrom = process.env.EMAIL_FROM

    process.env.EMAIL_PROVIDER = 'resend'
    process.env.EMAIL_API_KEY = 're_test_mock'
    process.env.EMAIL_FROM = 'Seham Latino <seham@sehamlatino.co>'
    process.env.NOTIFICATION_PROCESSING_STALE_MS = '800'
    process.env.NOTIFICATION_LEASE_RENEWAL_MS = '60000'
    resetEnvCacheForTests()

    let releaseSend: (() => void) | undefined
    const sendGate = new Promise<void>((resolve) => {
      releaseSend = resolve
    })

    sendViaResendMock.mockImplementation(async () => {
      await sendGate
      return { acceptance: 'accepted' as const, id: 'msg-should-not-send' }
    })

    const ref = `lease-lost-${Date.now()}`
    await enqueueNotification(payload, {
      eventReference: ref,
      notificationType: 'gift_delivery',
      recipient: `lease-lost-${Date.now()}@example.test`,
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

    const claimed = await claimNotificationBatch('stale-worker', 30)
    const oldToken = claimed.find((c) => c.id === rowId)?.claimToken
    expect(oldToken).toBeTruthy()

    const dispatchPromise = dispatchQueuedEmail(payload, rowId, { claimToken: oldToken! })

    await pool.query(
      `UPDATE notification_outbox SET status = 'queued', provider_reference = NULL, updated_at = NOW() - interval '2 hours' WHERE id = $1`,
      [rowId],
    )

    releaseSend!()
    const result = await dispatchPromise
    expect(result.status).toBe('skipped')
    if (result.status === 'skipped') {
      expect(['claim_lost', 'notification_claim_lost']).toContain(result.reason)
    }

    const row = await payload.findByID({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      id: rowId,
      overrideAccess: true,
    })
    expect(row.status).toBe('queued')
    expect(row.providerReference).toBeFalsy()

    if (prevProvider !== undefined) process.env.EMAIL_PROVIDER = prevProvider
    else delete process.env.EMAIL_PROVIDER
    if (prevKey !== undefined) process.env.EMAIL_API_KEY = prevKey
    else delete process.env.EMAIL_API_KEY
    if (prevFrom !== undefined) process.env.EMAIL_FROM = prevFrom
    else delete process.env.EMAIL_FROM
    delete process.env.NOTIFICATION_LEASE_RENEWAL_MS
    delete process.env.NOTIFICATION_PROCESSING_STALE_MS
    resetEnvCacheForTests()
    sendViaResendMock.mockReset()
  })
})