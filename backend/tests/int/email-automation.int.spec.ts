// @vitest-environment node
import config from '@/payload.config'
import { NOTIFICATION_OUTBOX_COLLECTION } from '@/lib/constants'
import { resetEnvCacheForTests } from '@/lib/env'
import { renderNotificationEmail } from '@/email/templates/registry'
import {
  dispatchQueuedEmail,
  emailProviderConfigured,
  enqueueNotification,
} from '@/services/transactional-email'
import { enqueueCommercePurchaseEmails } from '@/services/commerce-order-notifications'
import { sendViaResend } from '@/services/email-providers/resend'
import { privateLessonRejectedTemplate } from '@/email/templates/private-lesson-rejected'
import { getPayload, type Payload } from 'payload'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

let payload: Payload
const originalFetch = globalThis.fetch

beforeAll(async () => {
  payload = await getPayload({ config: await config })
})

afterEach(() => {
  globalThis.fetch = originalFetch
  vi.restoreAllMocks()
})

describe('Resend provider', () => {
  it('accepts successful API response', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      status: 200,
      json: async () => ({ id: 'msg-abc' }),
    }) as typeof fetch

    const result = await sendViaResend({
      apiKey: 're_test_key',
      from: 'Seham Latino <seham@sehamlatino.co>',
      to: 'user@example.test',
      subject: 'Hi',
      html: '<p>x</p>',
      text: 'x',
    })
    expect(result).toEqual({ acceptance: 'accepted', id: 'msg-abc' })
  })

  it('marks 4xx as rejected (non-retryable)', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      status: 422,
      json: async () => ({ message: 'Invalid recipient' }),
    }) as typeof fetch

    const result = await sendViaResend({
      apiKey: 're_test_key',
      from: 'from@test.co',
      to: 'bad',
      subject: 'Hi',
      html: '<p>x</p>',
      text: 'x',
    })
    expect(result.acceptance).toBe('rejected')
    expect(result).toMatchObject({ retryable: false })
  })

  it('marks 429 as retryable error', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      status: 429,
      json: async () => ({ message: 'Rate limit' }),
    }) as typeof fetch

    const result = await sendViaResend({
      apiKey: 're_test_key',
      from: 'from@test.co',
      to: 'user@example.test',
      subject: 'Hi',
      html: '<p>x</p>',
      text: 'x',
    })
    expect(result.acceptance).toBe('error')
    expect(result).toMatchObject({ retryable: true })
  })
})

describe('Email templates', () => {
  const origins = ['https://www.sehamlatino.co', 'https://admin.sehamlatino.co']

  it('renders Arabic RTL layout', () => {
    const result = renderNotificationEmail(
      'private_lesson_request_received',
      'ar',
      { fullName: 'سهام', offeringTitle: 'باقة خاصة', requestReference: 'PLR-1' },
      { allowedOrigins: origins },
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.email.html).toContain('dir="rtl"')
    expect(result.email.html).toContain('lang="ar"')
    expect(result.email.text).toContain('سهام')
  })

  it('renders English LTR layout', () => {
    const result = renderNotificationEmail(
      'private_lesson_request_received',
      'en',
      { fullName: 'Sam', requestReference: 'PLR-2' },
      { allowedOrigins: origins },
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.email.html).toContain('dir="ltr"')
    expect(result.email.html).toContain('lang="en"')
  })

  it('escapes HTML in dynamic variables', () => {
    const result = renderNotificationEmail(
      'private_lesson_request_received',
      'en',
      { fullName: '<script>alert(1)</script>', offeringTitle: 'Test & Co' },
      { allowedOrigins: origins },
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.email.html).not.toContain('<script>')
    expect(result.email.html).toContain('&amp;')
  })

  it('approved template omits payment CTA without trusted URL', () => {
    const result = renderNotificationEmail(
      'private_lesson_request_approved',
      'en',
      {
        fullName: 'A',
        finalPriceMinor: 50000,
        currency: 'ILS',
        paymentUrl: 'https://evil.example/pay',
      },
      { allowedOrigins: origins },
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.email.html).not.toContain('evil.example')
    expect(result.email.html).toContain('payment link will be sent')
  })

  it('approved template includes CTA for trusted payment URL', () => {
    const url = 'https://www.sehamlatino.co/checkout.html?order=PLR-1'
    const result = renderNotificationEmail(
      'private_lesson_request_approved',
      'en',
      {
        fullName: 'A',
        finalPriceMinor: 50000,
        currency: 'ILS',
        paymentUrl: url,
      },
      { allowedOrigins: origins },
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.email.html).toContain('checkout.html?order=PLR-1')
    expect(result.email.html).toContain('Complete payment')
  })

  it('rejected template never exposes internal notes', () => {
    const tpl = privateLessonRejectedTemplate('en', {
      fullName: 'X',
      customerRejectionReason: 'Schedule conflict',
      internalNotes: 'VIP — do not share',
    })
    expect(tpl.html).toContain('Schedule conflict')
    expect(tpl.html).not.toContain('VIP')
    expect(tpl.text).not.toContain('VIP')
  })

  it('email layout footer includes support address', () => {
    const result = renderNotificationEmail(
      'private_lesson_request_received',
      'en',
      { fullName: 'A' },
      { allowedOrigins: origins },
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.email.html).toContain('support@sehamlatino.co')
    expect(result.email.text).toContain('support@sehamlatino.co')
    expect(result.email.html).not.toContain('noreply@')
    expect(result.email.html).not.toContain('gmail.com')
  })

  it('paid order receipt confirms collection and keeps the invoice link', () => {
    const result = renderNotificationEmail(
      'order_confirmation',
      'en',
      {
        customerName: 'Sam',
        courseTitle: 'Bachata',
        orderReference: 'SEA-1',
        invoiceNumber: 'INV-1',
        invoiceUrl: 'https://www.sehamlatino.co/api/academy/v1/invoices/token',
        amountMinor: 500,
        discountMinor: 100,
        currency: 'ILS',
      },
      { allowedOrigins: origins },
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.email.html).toContain('payment was received')
    expect(result.email.html).toContain('INV-1')
    expect(result.email.html).toContain('SEA-1')
    expect(result.email.html).toContain('/invoices/token')
    expect(result.email.html).toContain('Discount')
  })

  it('fully discounted order receipt does not claim a collected amount', () => {
    const result = renderNotificationEmail(
      'order_confirmation',
      'ar',
      {
        orderReference: 'SEA-0',
        amountMinor: 0,
        discountMinor: 33500,
        currency: 'ILS',
        invoiceNumber: 'INV-0',
        invoiceUrl: 'https://www.sehamlatino.co/api/academy/v1/invoices/free',
      },
      { allowedOrigins: origins },
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.email.html).toContain('لم يتم تحصيل أي مبلغ')
    expect(result.email.html).not.toContain('تم تأكيد الدفع واستلام المبلغ')
    expect(result.email.html).toContain('INV-0')
  })

  it('course access email is separate from the receipt', () => {
    const result = renderNotificationEmail(
      'course_access_granted',
      'en',
      {
        courseTitle: 'Bachata',
        libraryUrl: 'https://www.sehamlatino.co/en/library.html',
      },
      { allowedOrigins: origins },
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.email.html).toContain('access to')
    expect(result.email.html).toContain('/en/library.html')
    expect(result.email.html).not.toContain('Amount collected')
  })

  it('payment confirmation requires settlement fields', () => {
    const incomplete = renderNotificationEmail(
      'payment_confirmation',
      'en',
      { orderReference: 'SEA-1' },
      { allowedOrigins: origins },
    )
    expect(incomplete.ok).toBe(false)
  })
})

describe('Outbox integration', () => {
  it('treats missing API key as not configured without throwing', () => {
    const prevProvider = process.env.EMAIL_PROVIDER
    const prevKey = process.env.EMAIL_API_KEY
    const prevResend = process.env.RESEND_API_KEY
    delete process.env.RESEND_API_KEY
    delete process.env.EMAIL_API_KEY
    process.env.EMAIL_PROVIDER = 'resend'
    resetEnvCacheForTests()
    expect(emailProviderConfigured()).toBe(false)
    if (prevProvider !== undefined) process.env.EMAIL_PROVIDER = prevProvider
    else delete process.env.EMAIL_PROVIDER
    if (prevKey !== undefined) process.env.EMAIL_API_KEY = prevKey
    else delete process.env.EMAIL_API_KEY
    if (prevResend !== undefined) process.env.RESEND_API_KEY = prevResend
    else delete process.env.RESEND_API_KEY
    resetEnvCacheForTests()
  })

  it('idempotent enqueue on eventReference', async () => {
    const ref = `email-idem-${Date.now()}`
    await enqueueNotification(payload, {
      eventReference: ref,
      notificationType: 'private_lesson_request_received',
      recipient: `idem-${Date.now()}@example.test`,
      locale: 'ar',
      payloadSummary: { fullName: 'Test' },
    })
    await enqueueNotification(payload, {
      eventReference: ref,
      notificationType: 'private_lesson_request_received',
      recipient: `idem-dup-${Date.now()}@example.test`,
      locale: 'en',
    })
    const rows = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: { eventReference: { equals: ref } },
      limit: 5,
      overrideAccess: true,
    })
    expect(rows.docs).toHaveLength(1)
  })

  it('skips invalid recipient at enqueue', async () => {
    const ref = `bad-recipient-${Date.now()}`
    await enqueueNotification(payload, {
      eventReference: ref,
      notificationType: 'gift_delivery',
      recipient: 'not-an-email',
      locale: 'en',
    })
    const rows = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: { eventReference: { equals: ref } },
      limit: 1,
      overrideAccess: true,
    })
    expect(rows.totalDocs).toBe(0)
  })

  it('commerce purchase emails only after verified settlement', async () => {
    const ref = `unsettled-order-${Date.now()}`
    await enqueueCommercePurchaseEmails(payload, ref)
    const rows = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: { eventReference: { contains: ref } },
      limit: 10,
      overrideAccess: true,
    })
    expect(rows.totalDocs).toBe(0)
  })

  it('does not resend rows already marked sent', async () => {
    const created = await payload.create({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      data: {
        eventReference: `sent-guard-${Date.now()}`,
        notificationType: 'gift_delivery',
        recipient: `sent-${Date.now()}@example.test`,
        locale: 'en',
        status: 'sent',
        attemptCount: 1,
        sentAt: new Date().toISOString(),
        payloadSummary: { recipientName: 'X' },
      },
      overrideAccess: true,
    })

    const result = await dispatchQueuedEmail(payload, created.id as number)
    expect(result).toEqual({ status: 'skipped', reason: 'already_sent' })
  })

  it('render blocks placeholder notification types', () => {
    const rendered = renderNotificationEmail('admin_alert', 'en', {}, { allowedOrigins: ['https://sehamlatino.com'] })
    expect(rendered.ok).toBe(false)
    if (!rendered.ok) expect(rendered.reason).toBe('template_not_implemented')
  })

  it('dispatch renders private lesson received without provider', async () => {
    const created = await payload.create({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      data: {
        eventReference: `dispatch-plr-${Date.now()}`,
        notificationType: 'private_lesson_request_received',
        recipient: `plr-${Date.now()}@example.test`,
        locale: 'ar',
        status: 'queued',
        attemptCount: 0,
        payloadSummary: { fullName: 'ليان', requestReference: 'PLR-T' },
      },
      overrideAccess: true,
    })

    const result = await dispatchQueuedEmail(payload, created.id as number)
    expect(['sent', 'not_configured', 'failed']).toContain(result.status)
  })
})