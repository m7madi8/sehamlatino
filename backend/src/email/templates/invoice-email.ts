import { greeting, paragraph, renderEmailLayout } from '@/email/layout'
import { escapeHtml } from '@/lib/escape-html'
import type { DisplayCurrency } from '@/lib/catalog-currency'
import { normalizeSafePublicUrl } from '@/lib/safe-public-url'

export type InvoiceEmailData = {
  customerName?: string
  orderReference?: string
  invoiceUrl?: string
  invoiceNumber?: string
  amountMinor?: number
  currency?: DisplayCurrency
  issuedAt?: string
}

function formatAmountLine(locale: 'ar' | 'en', minor: number, currency: DisplayCurrency): string {
  const major = (minor / 100).toFixed(2)
  const value = `<span style="direction:ltr;display:inline-block;">${escapeHtml(major)} ${escapeHtml(currency)}</span>`
  return locale === 'ar' ? `المبلغ: ${value}` : `Amount: ${value}`
}

export function invoiceEmailTemplate(
  locale: 'ar' | 'en',
  data: InvoiceEmailData,
  allowedOrigins: string[],
): { subject: string; html: string; text: string } | null {
  const invoiceUrl = normalizeSafePublicUrl(data.invoiceUrl, allowedOrigins)
  if (!invoiceUrl) return null

  const name = data.customerName?.trim() || (locale === 'ar' ? 'عزيزتي' : 'there')
  const ref = data.orderReference ? escapeHtml(data.orderReference) : ''
  const invNo = data.invoiceNumber ? escapeHtml(data.invoiceNumber) : ''

  const subject = locale === 'ar' ? 'فاتورتك من سهام لاتينو' : 'Your Seham Latino invoice'

  const lines: string[] = [
    greeting(locale, name),
    locale === 'ar'
      ? 'مرفق رابط فاتورتك الآمن أدناه.'
      : 'Your secure invoice link is below.',
  ]
  if (invNo) {
    lines.push(
      locale === 'ar'
        ? `رقم الفاتورة: <span style="direction:ltr;display:inline-block;">${invNo}</span>`
        : `Invoice number: <span style="direction:ltr;display:inline-block;">${invNo}</span>`,
    )
  }
  if (ref) {
    lines.push(
      locale === 'ar'
        ? `مرجع الطلب: <span style="direction:ltr;display:inline-block;">${ref}</span>`
        : `Order reference: <span style="direction:ltr;display:inline-block;">${ref}</span>`,
    )
  }
  if (
    typeof data.amountMinor === 'number' &&
    data.currency &&
    Number.isInteger(data.amountMinor)
  ) {
    lines.push(formatAmountLine(locale, data.amountMinor, data.currency))
  }

  const bodyHtml = paragraph(locale, lines)

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    heading: locale === 'ar' ? 'الفاتورة' : 'Invoice',
    bodyHtml,
    cta: {
      label: locale === 'ar' ? 'تحميل الفاتورة' : 'Download invoice',
      href: invoiceUrl,
    },
  })

  return { subject, html, text }
}