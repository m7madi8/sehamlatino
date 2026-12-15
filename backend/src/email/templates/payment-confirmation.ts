import { formatMinorForEmail } from '@/email/format-money'
import { greeting, paragraph, renderEmailLayout } from '@/email/layout'
import type { DisplayCurrency } from '@/lib/catalog-currency'
import { escapeHtml } from '@/lib/escape-html'
import { normalizeSafePublicUrl } from '@/lib/safe-public-url'

export type PaymentConfirmationData = {
  customerName?: string
  orderReference?: string
  amountMinor?: number
  currency?: DisplayCurrency
  productTitle?: string
  paidAt?: string
  invoiceUrl?: string
}

export function paymentConfirmationTemplate(
  locale: 'ar' | 'en',
  data: PaymentConfirmationData,
  allowedOrigins: string[],
): { subject: string; html: string; text: string } {
  const name = data.customerName?.trim() || (locale === 'ar' ? 'عزيزتي' : 'there')
  const product = escapeHtml(data.productTitle || (locale === 'ar' ? 'خدمتك' : 'your purchase'))
  const ref = data.orderReference ? escapeHtml(data.orderReference) : ''
  const invoiceUrl = normalizeSafePublicUrl(data.invoiceUrl, allowedOrigins)

  let amountLine = ''
  if (typeof data.amountMinor === 'number' && data.currency) {
    const display = escapeHtml(formatMinorForEmail(data.amountMinor, data.currency))
    amountLine =
      locale === 'ar'
        ? `المبلغ المدفوع: <strong>${display}</strong> (${escapeHtml(data.currency)}).`
        : `Amount paid: <strong>${display}</strong> (${escapeHtml(data.currency)}).`
  }

  const paidAt =
    data.paidAt && !Number.isNaN(Date.parse(data.paidAt))
      ? escapeHtml(
          new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
            dateStyle: 'medium',
            timeStyle: 'short',
          }).format(new Date(data.paidAt)),
        )
      : ''

  const subject = locale === 'ar' ? 'تأكيد الدفع' : 'Payment confirmed'

  const bodyHtml = paragraph(locale, [
    greeting(locale, name),
    locale === 'ar'
      ? `تم استلام دفعتك لـ <strong>${product}</strong> بنجاح.`
      : `We have received your payment for <strong>${product}</strong>.`,
    ref
      ? locale === 'ar'
        ? `رقم الطلب: <span style="direction:ltr;display:inline-block;">${ref}</span>`
        : `Order reference: <span style="direction:ltr;display:inline-block;">${ref}</span>`
      : '',
    amountLine,
    paidAt
      ? locale === 'ar'
        ? `تاريخ العملية: ${paidAt}`
        : `Transaction date: ${paidAt}`
      : '',
  ].filter(Boolean))

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    heading: locale === 'ar' ? 'تم تأكيد الدفع' : 'Payment received',
    bodyHtml,
    cta: invoiceUrl
      ? {
          label: locale === 'ar' ? 'عرض الفاتورة' : 'View invoice',
          href: invoiceUrl,
        }
      : undefined,
  })

  return { subject, html, text }
}