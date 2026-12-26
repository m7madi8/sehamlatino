// @vitest-environment node
import { buildCommerceInvoiceDocument } from '@/invoice/build-document'
import { renderCommerceInvoiceHtmlFromDocument } from '@/invoice/render-html'
import type { CommerceInvoiceDocument } from '@/invoice/types'
import { GET as invoiceGET } from '@/server/academy-v1/routes/invoices/[token]'
import { describe, expect, it } from 'vitest'

function sampleDoc(overrides: Partial<CommerceInvoiceDocument> = {}): CommerceInvoiceDocument {
  return {
    locale: 'en',
    invoiceNumber: 'INV-20261220-42',
    orderReference: 'SEA-42',
    issuedAt: '2026-12-20T12:00:00.000Z',
    customerName: 'Test User',
    customerEmail: 'user@example.test',
    currency: 'ILS',
    lineItems: [
      {
        description: 'Bachata Lady Style',
        quantity: 1,
        unitPriceMinor: 33500,
        lineTotalMinor: 33500,
      },
    ],
    subtotalMinor: 33500,
    discountMinor: 0,
    taxMinor: 0,
    totalMinor: 33500,
    amountPaidMinor: 33500,
    balanceDueMinor: 0,
    paymentSettled: true,
    paidAt: '2026-12-20T12:01:00.000Z',
    logoUrl: null,
    academyUrl: 'https://www.sehamlatino.co',
    supportEmail: 'support@sehamlatino.co',
    ...overrides,
  }
}

describe('commerce invoice document', () => {
  it('builds line items and totals from order snapshot without recalculating', () => {
    const doc = buildCommerceInvoiceDocument(
      {
        orderReference: 'SEA-99',
        subtotalMinor: 40000,
        discountMinor: 10000,
        taxMinor: 0,
        totalMinor: 30000,
        currency: 'ILS',
        paymentStatus: 'paid',
        paidAt: '2026-01-01T00:00:00.000Z',
        items: [
          {
            titleSnapshot: 'Course A',
            quantity: 2,
            unitPriceMinor: 20000,
            lineTotalMinor: 40000,
          },
        ],
      },
      {
        invoiceNumber: 'INV-X',
        amountMinor: 30000,
        currency: 'ILS',
        issuedAt: '2026-01-02T00:00:00.000Z',
        customerName: 'Noa',
        customerEmail: 'noa@example.test',
      },
    )
    expect(doc).not.toBeNull()
    expect(doc!.subtotalMinor).toBe(40000)
    expect(doc!.discountMinor).toBe(10000)
    expect(doc!.totalMinor).toBe(30000)
    expect(doc!.amountPaidMinor).toBe(30000)
    expect(doc!.lineItems[0]?.quantity).toBe(2)
  })

  it('represents 100% discount with zero total and zero paid', () => {
    const doc = buildCommerceInvoiceDocument(
      {
        orderReference: 'SEA-FREE',
        subtotalMinor: 33500,
        discountMinor: 33500,
        totalMinor: 0,
        paymentStatus: 'paid',
        items: [{ titleSnapshot: 'Promo', quantity: 1, unitPriceMinor: 33500, lineTotalMinor: 33500 }],
      },
      {
        invoiceNumber: 'INV-FREE',
        amountMinor: 0,
        currency: 'ILS',
        issuedAt: '2026-01-01T00:00:00.000Z',
      },
    )
    expect(doc!.totalMinor).toBe(0)
    expect(doc!.amountPaidMinor).toBe(0)
  })

  it('renders RTL Arabic and LTR English', () => {
    const ar = renderCommerceInvoiceHtmlFromDocument(sampleDoc({ locale: 'ar' }))
    const en = renderCommerceInvoiceHtmlFromDocument(sampleDoc({ locale: 'en' }))
    expect(ar).toContain('dir="rtl"')
    expect(en).toContain('dir="ltr"')
    expect(ar).toContain('فاتورة')
    expect(en).toContain('Invoice')
  })

  it('formats currency per locale in HTML', () => {
    const en = renderCommerceInvoiceHtmlFromDocument(sampleDoc({ locale: 'en' }))
    const ar = renderCommerceInvoiceHtmlFromDocument(sampleDoc({ locale: 'ar' }))
    expect(en).toContain('<bdi class="money" dir="ltr"><span class="cur">₪</span>335.00</bdi>')
    expect(ar).toContain('<bdi class="money" dir="ltr"><span class="cur">₪</span>335.00</bdi>')
    expect(en).not.toContain('ILS 335.00')
  })

  it('shows the stored tax amount, including zero, without inventing a rate', () => {
    const html = renderCommerceInvoiceHtmlFromDocument(sampleDoc({ taxMinor: 0 }))
    expect(html).toMatch(/data-field="tax_row"(?! hidden)/)
    expect(html).toContain('<span class="cur">₪</span>0.00')
  })

  it('shows tax only when stored on order', () => {
    const html = renderCommerceInvoiceHtmlFromDocument(
      sampleDoc({ taxMinor: 1700, totalMinor: 35200, amountPaidMinor: 35200 }),
    )
    expect(html).toMatch(/data-field="tax_row"(?! hidden)/)
    expect(html).toContain('<span class="cur">₪</span>17.00')
  })

  it('escapes XSS in customer and line description', () => {
    const html = renderCommerceInvoiceHtmlFromDocument(
      sampleDoc({
        customerName: '<script>x</script>',
        lineItems: [
          {
            description: '<img onerror=1>',
            quantity: 1,
            unitPriceMinor: 100,
            lineTotalMinor: 100,
          },
        ],
        totalMinor: 100,
        subtotalMinor: 100,
        amountPaidMinor: 100,
      }),
    )
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;')
    expect(html).toContain('&lt;img')
  })

  it('includes print toolbar and A4 print styles', () => {
    const html = renderCommerceInvoiceHtmlFromDocument(sampleDoc())
    expect(html).toContain('@page')
    expect(html).toContain('@page :first')
    expect(html).toContain('sl-toolbar')
    expect(html).toContain('window.print')
    expect(html).toContain('IBM Plex Sans Arabic')
  })

  it('binds data-fields, latin digits, and sheet status', () => {
    const html = renderCommerceInvoiceHtmlFromDocument(sampleDoc({ locale: 'ar' }))
    expect(html).toContain('data-status="paid"')
    expect(html).toContain('data-field="invoice_number"')
    expect(html).toContain('<bdi dir="ltr">INV-20261220-42</bdi>')
    expect(html).toContain('<bdi dir="ltr">user@example.test</bdi>')
    expect(html).toContain('20 ديسمبر 2026')
    expect(html).not.toMatch(/[٠-٩]/)
    expect(html).toMatch(/data-field="discount_row" hidden/)
    expect(html).toMatch(/data-field="customer_phone_row" hidden/)
  })

  it('includes authoritative customer contact, payment reference, and exact zero tax', () => {
    const doc = buildCommerceInvoiceDocument(
      {
        orderReference: 'SEA-DETAILS',
        subtotalMinor: 18000,
        discountMinor: 2000,
        taxMinor: 0,
        totalMinor: 16000,
        currency: 'ILS',
        paymentStatus: 'paid',
        paidAt: '2026-12-25T10:30:00.000Z',
        customerSnapshot: {
          phoneE164: '+972501234567',
          location: 'Haifa, 14 Long Street',
          checkoutLocale: 'en',
        },
        items: [{ titleSnapshot: 'Private lesson package', quantity: 1, unitPriceMinor: 18000, lineTotalMinor: 18000 }],
      },
      {
        invoiceNumber: 'INV-20261225-9',
        amountMinor: 16000,
        currency: 'ILS',
        issuedAt: '2026-12-25T10:30:00.000Z',
        customerName: 'A Long Customer Name',
        customerEmail: 'buyer@example.test',
        paymentReference: 'HYP-TXN-123456',
      },
    )!
    const html = renderCommerceInvoiceHtmlFromDocument(doc)
    expect(doc.customerPhone).toBe('+972501234567')
    expect(doc.customerLocation).toBe('Haifa, 14 Long Street')
    expect(html).toContain('HYP-TXN-123456')
    expect(html).toContain('Haifa, 14 Long Street')
    expect(html).toContain('160.00')
    expect(html).toContain('0.00')
  })

  it('marks partial and unpaid sheets from amounts without inventing extras', () => {
    const partial = renderCommerceInvoiceHtmlFromDocument(
      sampleDoc({
        paymentSettled: false,
        amountPaidMinor: 10000,
        balanceDueMinor: 23500,
      }),
    )
    const unpaid = renderCommerceInvoiceHtmlFromDocument(
      sampleDoc({
        paymentSettled: false,
        amountPaidMinor: 0,
        balanceDueMinor: 33500,
        paidAt: undefined,
      }),
    )
    expect(partial).toContain('data-status="partial"')
    expect(unpaid).toContain('data-status="unpaid"')
    expect(unpaid).toMatch(/data-field="payment_date_row" hidden/)
    expect(unpaid).toMatch(/data-field="payment_due_row" hidden/)
  })

  it('rejects invalid invoice token length', async () => {
    const res = await invoiceGET(new Request('http://localhost/invoices/short'), {
      params: Promise.resolve({ token: 'short' }),
    })
    expect(res.status).toBe(404)
  })
})
