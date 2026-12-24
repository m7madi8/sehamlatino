import { beforeEach, describe, expect, it, vi } from 'vitest'

import { dispatchQueuedEmail } from '@/services/transactional-email'

const renderHtmlToPdfBuffer = vi.fn()

vi.mock('@/services/commerce-invoice-pdf', () => ({
  renderHtmlToPdfBuffer: (...args: unknown[]) => renderHtmlToPdfBuffer(...args),
}))

vi.mock('@/services/commerce-invoice-render', () => ({
  renderCommerceInvoiceHtmlFromOrder: () => '<html>invoice</html>',
}))

vi.mock('@/email/templates/registry', () => ({
  renderNotificationEmail: () => ({
    ok: true,
    email: { subject: 'Invoice', html: '<p>hi</p>', text: 'hi' },
  }),
}))

vi.mock('@/services/email-providers/resend', () => ({
  sendViaResend: vi.fn(async () => ({ ok: true, id: 'resend_1' })),
  sanitizeProviderReason: (s: string) => s,
}))

const patchOutboxIfClaimHeld = vi.fn()
vi.mock('@/lib/notification-outbox-claim', () => ({
  patchOutboxIfClaimHeld: (...args: unknown[]) => patchOutboxIfClaimHeld(...args),
  patchOutboxWithoutActiveClaim: vi.fn(),
  isNotificationClaimToken: () => true,
}))

const markNotificationFailedForClaim = vi.fn()
vi.mock('@/lib/notification-outbox-state', () => ({
  markNotificationFailedForClaim: (...args: unknown[]) => markNotificationFailedForClaim(...args),
  markNotificationFailed: vi.fn(),
}))

function mockPayload(row: Record<string, unknown>) {
  return {
    findByID: vi.fn(async () => row),
    find: vi.fn(async ({ collection }: { collection: string }) => {
      if (collection === 'orders') {
        return { docs: [{ id: 1, orderReference: 'ORD-1', items: [] }] }
      }
      if (collection === 'commerce-invoices') {
        return {
          docs: [
            {
              invoiceNumber: 'INV-1',
              customerName: 'Test',
              customerEmail: 'a@example.com',
              amountMinor: 1000,
              currency: 'ILS',
              issuedAt: new Date().toISOString(),
            },
          ],
        }
      }
      return { docs: [] }
    }),
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  } as never
}

describe('invoice_email PDF gate', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('APP_ENV', 'test')
    vi.stubEnv('EMAIL_PROVIDER', 'stub')
    vi.stubEnv('EMAIL_FROM', 'seham@sehamlatino.co')
    vi.stubEnv('FRONTEND_URL', 'http://localhost:3000')
    vi.stubEnv('SERVER_URL', 'http://localhost:3000')
  })

  it('does not send email when pdf generation fails (retryable)', async () => {
    renderHtmlToPdfBuffer.mockResolvedValue({ ok: false, reason: 'browser OOM' })
    const row = {
      id: 42,
      status: 'processing',
      notificationType: 'invoice_email',
      recipient: 'buyer@example.com',
      locale: 'ar',
      payloadSummary: { orderReference: 'ORD-1' },
      providerReference: 'claim-token',
      attemptCount: 1,
    }
    const payload = mockPayload(row)
    const result = await dispatchQueuedEmail(payload, 42, { claimToken: 'claim-token' })
    expect(result.status).toBe('failed')
    expect(markNotificationFailedForClaim).toHaveBeenCalledWith(
      payload,
      42,
      'claim-token',
      'invoice_pdf:browser OOM',
      1,
      { permanent: false },
    )
    expect(patchOutboxIfClaimHeld).not.toHaveBeenCalled()
  })

  it('does not send when pdf is missing after html render', async () => {
    renderHtmlToPdfBuffer.mockResolvedValue({ ok: false, reason: 'pdf_too_small' })
    const row = {
      id: 43,
      status: 'processing',
      notificationType: 'invoice_email',
      recipient: 'buyer@example.com',
      locale: 'ar',
      payloadSummary: { orderReference: 'ORD-1' },
      providerReference: 'claim-token',
      attemptCount: 0,
    }
    const payload = mockPayload(row)
    const result = await dispatchQueuedEmail(payload, 43, { claimToken: 'claim-token' })
    expect(result.status).toBe('failed')
    expect(markNotificationFailedForClaim).toHaveBeenCalled()
  })

  it('sends once when pdf ok (no duplicate on second dispatch after sent)', async () => {
    renderHtmlToPdfBuffer.mockResolvedValue({ ok: true, buffer: Buffer.from('%PDF-1.4') })
    const sentRow = {
      id: 44,
      status: 'sent',
      notificationType: 'invoice_email',
      recipient: 'buyer@example.com',
      locale: 'ar',
      payloadSummary: { orderReference: 'ORD-1' },
      providerReference: 'resend_1',
      attemptCount: 2,
    }
    const payload = mockPayload(sentRow)
    const again = await dispatchQueuedEmail(payload, 44, { claimToken: 'claim-token' })
    expect(again).toEqual({ status: 'skipped', reason: 'already_sent' })
    expect(renderHtmlToPdfBuffer).not.toHaveBeenCalled()
  })
})