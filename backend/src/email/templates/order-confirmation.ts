import { detailPanel, proseBlock } from '@/email/components'
import { formatMinorForEmail } from '@/email/format-money'
import { greeting, renderEmailLayout } from '@/email/layout'
import type { DisplayCurrency } from '@/lib/catalog-currency'
import { escapeHtml } from '@/lib/escape-html'
import { normalizeSafePublicUrl } from '@/lib/safe-public-url'

export type OrderConfirmationData = {
  customerName?: string
  courseTitle?: string
  orderReference?: string
  invoiceNumber?: string
  invoiceUrl?: string
  amountMinor?: number
  discountMinor?: number
  currency?: DisplayCurrency
}

export function orderConfirmationTemplate(
  locale: 'ar' | 'en',
  data: OrderConfirmationData,
  allowedOrigins: string[],
): { subject: string; html: string; text: string } {
  const name = data.customerName?.trim() || (locale === 'ar' ? '' : '')
  const greetName = name || (locale === 'ar' ? 'صديقتنا' : 'there')
  const course = escapeHtml(data.courseTitle || (locale === 'ar' ? 'طلبك' : 'your order'))
  const ref = data.orderReference?.trim()
  const invoiceNumber = data.invoiceNumber?.trim()
  const invoiceUrl = normalizeSafePublicUrl(data.invoiceUrl, allowedOrigins)
  const collected =
    typeof data.amountMinor === 'number' && data.amountMinor > 0

  const subject = locale === 'ar' ? 'تأكيد طلبك' : 'Your order is confirmed'

  const intro =
    locale === 'ar'
      ? collected
        ? `تم تأكيد طلبك لـ <strong>${course}</strong>، واستلمنا الدفع بنجاح.`
        : `تم تأكيد طلبك لـ <strong>${course}</strong> بشكل كامل. لم يُحصَّل أي مبلغ — الخصم غطّى المبلغ بالكامل.`
      : collected
        ? `Your order for <strong>${course}</strong> is confirmed, and your payment was received.`
        : `Your order for <strong>${course}</strong> is complete. No payment was collected — your discount covered the full amount.`

  const rows: { label: string; value: string; mono?: boolean }[] = []
  if (ref) {
    rows.push({
      label: locale === 'ar' ? 'رقم الطلب' : 'Order reference',
      value: escapeHtml(ref),
      mono: true,
    })
  }
  if (invoiceNumber) {
    rows.push({
      label: locale === 'ar' ? 'رقم الفاتورة' : 'Invoice number',
      value: escapeHtml(invoiceNumber),
      mono: true,
    })
  }
  if (typeof data.amountMinor === 'number' && data.currency) {
    const display = escapeHtml(formatMinorForEmail(data.amountMinor, data.currency, locale))
    rows.push({
      label: collected
        ? locale === 'ar'
          ? 'المبلغ المحصّل'
          : 'Amount paid'
        : locale === 'ar'
          ? 'الإجمالي'
          : 'Order total',
      value: `<strong>${display}</strong>`,
      mono: true,
    })
  }
  if (
    typeof data.discountMinor === 'number' &&
    data.discountMinor > 0 &&
    data.currency
  ) {
    const discount = escapeHtml(formatMinorForEmail(data.discountMinor, data.currency, locale))
    rows.push({
      label: locale === 'ar' ? 'الخصم' : 'Discount applied',
      value: discount,
      mono: true,
    })
  }

  const bodyHtml =
    proseBlock(locale, [greeting(locale, greetName), intro]) + detailPanel(locale, rows)

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    heading: locale === 'ar' ? 'طلبك مؤكَّد' : 'Order confirmed',
    preheader: collected
      ? locale === 'ar'
        ? 'تفاصيل الطلب والفاتورة'
        : 'Order details and invoice'
      : locale === 'ar'
        ? 'طلب مكتمل بخصم كامل'
        : 'Order completed with full discount',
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