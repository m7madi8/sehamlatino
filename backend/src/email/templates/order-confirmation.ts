import { formatMinorForEmail } from '@/email/format-money'
import { greeting, paragraph, renderEmailLayout } from '@/email/layout'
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
  const name = data.customerName?.trim() || (locale === 'ar' ? 'عزيزتي' : 'there')
  const course = escapeHtml(data.courseTitle || (locale === 'ar' ? 'طلبك' : 'your order'))
  const ref = data.orderReference ? escapeHtml(data.orderReference) : ''
  const invoiceNumber = data.invoiceNumber ? escapeHtml(data.invoiceNumber) : ''
  const invoiceUrl = normalizeSafePublicUrl(data.invoiceUrl, allowedOrigins)
  const collected = typeof data.amountMinor === 'number' && data.amountMinor > 0

  const subject = locale === 'ar' ? 'تأكيد الطلب والفاتورة' : 'Your order and invoice'

  const lines = [
    greeting(locale, name),
    locale === 'ar'
      ? `تم إنشاء طلبك لـ <strong>${course}</strong> وإتمام العملية.`
      : `Your order for <strong>${course}</strong> has been created and completed.`,
    collected
      ? locale === 'ar'
        ? 'تم تأكيد الدفع واستلام المبلغ بنجاح.'
        : 'Your payment was received successfully.'
      : locale === 'ar'
        ? 'تم تأكيد الطلب. لم يتم تحصيل أي مبلغ، لأن الخصم غطى السعر بالكامل.'
        : 'Your order is confirmed. No payment was collected, because the discount covered the full price.',
    ref
      ? locale === 'ar'
        ? `رقم الطلب: <span style="direction:ltr;display:inline-block;">${ref}</span>`
        : `Order reference: <span style="direction:ltr;display:inline-block;">${ref}</span>`
      : '',
    invoiceNumber
      ? locale === 'ar'
        ? `رقم الفاتورة: <span style="direction:ltr;display:inline-block;">${invoiceNumber}</span>`
        : `Invoice number: <span style="direction:ltr;display:inline-block;">${invoiceNumber}</span>`
      : '',
  ]

  if (typeof data.amountMinor === 'number' && data.currency) {
    const display = escapeHtml(formatMinorForEmail(data.amountMinor, data.currency))
    lines.push(
      collected
        ? locale === 'ar'
          ? `المبلغ المحصّل: <strong>${display}</strong> (${escapeHtml(data.currency)}).`
          : `Amount collected: <strong>${display}</strong> (${escapeHtml(data.currency)}).`
        : locale === 'ar'
          ? `المبلغ المستحق: <strong>${display}</strong> (${escapeHtml(data.currency)}).`
          : `Amount due: <strong>${display}</strong> (${escapeHtml(data.currency)}).`,
    )
  }

  if (typeof data.discountMinor === 'number' && data.discountMinor > 0 && data.currency) {
    const discount = escapeHtml(formatMinorForEmail(data.discountMinor, data.currency))
    lines.push(
      locale === 'ar'
        ? `الخصم: <strong>${discount}</strong> (${escapeHtml(data.currency)}).`
        : `Discount: <strong>${discount}</strong> (${escapeHtml(data.currency)}).`,
    )
  }

  const bodyHtml = paragraph(locale, lines.filter(Boolean))

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    heading: locale === 'ar' ? 'تأكيد الطلب' : 'Order confirmed',
    preheader: collected
      ? locale === 'ar'
        ? 'تم تأكيد الدفع والفاتورة'
        : 'Payment and invoice confirmed'
      : locale === 'ar'
        ? 'تم تأكيد الطلب من دون تحصيل مبلغ'
        : 'Order confirmed with no amount collected',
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
