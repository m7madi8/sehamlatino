import { detailPanel, proseBlock } from '@/email/components'
import { formatMinorForEmail } from '@/email/format-money'
import { greeting, renderEmailLayout } from '@/email/layout'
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
  const name = data.customerName?.trim() || (locale === 'ar' ? 'صديقتنا' : 'there')
  const product = escapeHtml(data.productTitle || (locale === 'ar' ? 'شرائك' : 'your purchase'))
  const ref = data.orderReference?.trim()
  const invoiceUrl = normalizeSafePublicUrl(data.invoiceUrl, allowedOrigins)

  const paidAt =
    data.paidAt && !Number.isNaN(Date.parse(data.paidAt))
      ? new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(new Date(data.paidAt))
      : ''

  const subject = locale === 'ar' ? 'تم استلام دفعتك' : 'Payment received'

  const rows: { label: string; value: string; mono?: boolean }[] = []
  if (ref) {
    rows.push({
      label: locale === 'ar' ? 'رقم الطلب' : 'Order reference',
      value: escapeHtml(ref),
      mono: true,
    })
  }
  if (typeof data.amountMinor === 'number' && data.currency) {
    const display = escapeHtml(formatMinorForEmail(data.amountMinor, data.currency, locale))
    rows.push({
      label: locale === 'ar' ? 'المبلغ' : 'Amount',
      value: `<strong>${display}</strong>`,
      mono: true,
    })
  }
  if (paidAt) {
    rows.push({
      label: locale === 'ar' ? 'وقت العملية' : 'Transaction time',
      value: escapeHtml(paidAt),
    })
  }

  const bodyHtml =
    proseBlock(locale, [
      greeting(locale, name),
      locale === 'ar'
        ? `استلمنا دفعتك مقابل <strong>${product}</strong> بنجاح.`
        : `We have successfully received your payment for <strong>${product}</strong>.`,
    ]) + detailPanel(locale, rows)

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    heading: locale === 'ar' ? 'الدفع مكتمل' : 'Payment complete',
    preheader: locale === 'ar' ? 'تأكيد استلام المبلغ' : 'Payment receipt',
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