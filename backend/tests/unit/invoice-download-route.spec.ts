import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderNotificationEmail } from '@/email/templates/registry'

const { getPayloadMock, renderPdfMock, renderHtmlMock, paymentReferenceMock } = vi.hoisted(() => ({
  getPayloadMock: vi.fn(),
  renderPdfMock: vi.fn(),
  renderHtmlMock: vi.fn(),
  paymentReferenceMock: vi.fn(),
}))

vi.mock('@/lib/payload-proxy', () => ({ getPayloadInstance: getPayloadMock }))
vi.mock('@/services/commerce-invoice-render', () => ({
  renderCommerceInvoiceHtmlFromOrder: renderHtmlMock,
}))
vi.mock('@/services/commerce-invoice-pdf', () => ({ renderHtmlToPdfBuffer: renderPdfMock }))
vi.mock('@/services/commerce-payment-reference', () => ({
  getVerifiedCommercePaymentReference: paymentReferenceMock,
}))

const { GET } = await import('@/server/academy-v1/routes/invoices/[token]')

describe('invoice download capability route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getPayloadMock.mockResolvedValue({
      find: vi.fn(async () => ({
        docs: [
          {
            invoiceNumber: 'INV-20261225-7',
            amountMinor: 18000,
            currency: 'ILS',
            issuedAt: '2026-12-25T10:00:00.000Z',
            customerName: 'Test Recipient',
            customerEmail: 'recipient@example.test',
            order: { id: 7, orderReference: 'ORD-7', paymentStatus: 'paid' },
          },
        ],
      })),
    })
    renderHtmlMock.mockReturnValue('<html>final invoice</html>')
    renderPdfMock.mockResolvedValue({ ok: true, buffer: Buffer.from('%PDF-1.7 safe invoice') })
    paymentReferenceMock.mockResolvedValue('HYP-TXN-7')
  })

  it('returns the final PDF only for a valid paid invoice capability token', async () => {
    const res = await GET(new Request('https://api.sehamlatino.co/invoices/0123456789abcdef?download=pdf'), {
      params: Promise.resolve({ token: '0123456789abcdef' }),
    })
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('application/pdf')
    expect(res.headers.get('cache-control')).toContain('no-store')
    expect(res.headers.get('content-disposition')).toContain('INV-20261225-7.pdf')
    expect(Buffer.from(await res.arrayBuffer()).toString()).toContain('%PDF-1.7')
    expect(renderHtmlMock).toHaveBeenCalledWith(expect.any(Object), expect.objectContaining({ paymentReference: 'HYP-TXN-7' }))
  })

  it('does not resolve an invalid or unknown token to an invoice', async () => {
    const payload = await getPayloadMock()
    payload.find.mockResolvedValueOnce({ docs: [] })
    const res = await GET(new Request('https://api.sehamlatino.co/invoices/0123456789abcdef?download=pdf'), {
      params: Promise.resolve({ token: '0123456789abcdef' }),
    })
    expect(res.status).toBe(404)
    expect(renderPdfMock).not.toHaveBeenCalled()
  })

  it('does not expose invoices for unpaid orders', async () => {
    getPayloadMock.mockResolvedValueOnce({
      find: vi.fn(async () => ({
        docs: [{ invoiceNumber: 'INV-X', order: { id: 8, paymentStatus: 'unpaid' } }],
      })),
    })
    const res = await GET(new Request('https://api.sehamlatino.co/invoices/0123456789abcdef?download=pdf'), {
      params: Promise.resolve({ token: '0123456789abcdef' }),
    })
    expect(res.status).toBe(404)
    expect(renderPdfMock).not.toHaveBeenCalled()
  })
})

describe('registration payment confirmation email', () => {
  it('uses the final invoice PDF destination in HTML and plain text', () => {
    const url = 'https://api.sehamlatino.co/api/academy/v1/invoices/0123456789abcdef?download=pdf'
    const rendered = renderNotificationEmail(
      'invoice_email',
      'en',
      {
        isRegistrationOrder: true,
        invoiceUrl: url,
        invoiceNumber: 'INV-20261225-7',
        amountMinor: 18000,
        currency: 'ILS',
        orderReference: 'ORD-7',
      },
      { allowedOrigins: ['https://api.sehamlatino.co'] },
    )
    expect(rendered.ok).toBe(true)
    if (!rendered.ok) return
    expect(rendered.email.subject).toContain('Payment confirmed')
    expect(rendered.email.html).toContain(`href="${url}"`)
    expect(rendered.email.html).toContain('Download invoice PDF')
    expect(rendered.email.text).toContain(url)
    expect(rendered.email.text).toContain('Download invoice PDF')
  })
})
