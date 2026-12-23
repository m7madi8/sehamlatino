import { buildCommerceInvoiceDocument } from '@/invoice/build-document'
import { renderCommerceInvoiceHtmlFromDocument } from '@/invoice/render-html'
import type { CommerceInvoiceDocument } from '@/invoice/types'
import type { DisplayCurrency } from '@/lib/catalog-currency'

/** @deprecated Prefer CommerceInvoiceDocument + buildCommerceInvoiceDocument */
export type CommerceInvoiceRenderInput = {
  locale: 'ar' | 'en'
  invoiceNumber: string
  orderReference: string
  customerName: string
  customerEmail: string
  amountMinor: number
  currency: DisplayCurrency
  issuedAt: string
}

export function renderCommerceInvoiceHtmlFromOrder(
  order: Parameters<typeof buildCommerceInvoiceDocument>[0],
  invoice: Parameters<typeof buildCommerceInvoiceDocument>[1],
): string | null {
  const doc = buildCommerceInvoiceDocument(order, invoice)
  if (!doc) return null
  return renderCommerceInvoiceHtmlFromDocument(doc)
}

export function renderCommerceInvoiceHtmlForPreview(doc: CommerceInvoiceDocument): string {
  return renderCommerceInvoiceHtmlFromDocument(doc)
}

/** Legacy single-line invoice — kept for callers that only pass invoice row fields. */
export function renderCommerceInvoiceHtml(input: CommerceInvoiceRenderInput): string {
  const doc = buildCommerceInvoiceDocument(
    {
      orderReference: input.orderReference,
      subtotalMinor: input.amountMinor,
      discountMinor: 0,
      taxMinor: 0,
      totalMinor: input.amountMinor,
      paymentStatus: 'paid',
      items: [
        {
          titleSnapshot: input.locale === 'ar' ? 'شراء من سهام لاتينو' : 'Seham Latino purchase',
          quantity: 1,
          unitPriceMinor: input.amountMinor,
          lineTotalMinor: input.amountMinor,
        },
      ],
      customerSnapshot: { checkoutLocale: input.locale },
    },
    {
      invoiceNumber: input.invoiceNumber,
      amountMinor: input.amountMinor,
      currency: input.currency,
      issuedAt: input.issuedAt,
      customerName: input.customerName,
      customerEmail: input.customerEmail,
    },
  )
  if (!doc) return ''
  return renderCommerceInvoiceHtmlFromDocument(doc)
}