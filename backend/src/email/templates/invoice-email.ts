import { detailPanel, proseBlock } from '@/email/components'
import { formatMinorForEmail } from '@/email/format-money'
import { greeting, renderEmailLayout } from '@/email/layout'
import type { DisplayCurrency } from '@/lib/catalog-currency'
import { escapeHtml } from '@/lib/escape-html'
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

export function invoiceEmailTemplate(
  locale: 'ar' | 'en',
  data: InvoiceEmailData,
  allowedOrigins: string[],
): { subject: string; html: string; text: string } | null {
  const invoiceUrl = normalizeSafePublicUrl(data.invoiceUrl, allowedOrigins)
  if (!invoiceUrl) return null

  const name = data.customerName?.trim() || (locale === 'ar' ? 'صديقتنا' : 'there')
  const ref = data.orderReference?.trim()
  const invNo = data.invoiceNumber?.trim()

  const subject = locale === 'ar' ? 'فاتورتك من سهام لاتينو' : 'Your Seham Latino invoice'

  const rows: { label: string; value: string; mono?: boolean }[] = []
  if (invNo) {
    rows.push({
      label: locale === 'ar' ? 'رقم الفاتورة' : 'Invoice number',
      value: escapeHtml(invNo),
      mono: true,
    })
  }
  if (ref) {
    rows.push({
      label: locale === 'ar' ? 'مرجع الطلب' : 'Order reference',
      value: escapeHtml(ref),
      mono: true,
    })
  }
  if (
    typeof data.amountMinor === 'number' &&
    data.currency &&
    Number.isInteger(data.amountMinor)
  ) {
    rows.push({
      label: locale === 'ar' ? 'المبلغ' : 'Amount',
      value: escapeHtml(formatMinorForEmail(data.amountMinor, data.currency, locale)),
      mono: true,
    })
  }

  const bodyHtml =
    proseBlock(locale, [
      greeting(locale, name),
      locale === 'ar'
        ? 'فيما يلي تفاصيل فاتورتك. يمكنك فتحها أو تحميلها من الرابط الآمن أدناه.'
        : 'Below are your invoice details. You can open or download it from the secure link below.',
    ]) + detailPanel(locale, rows)

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    heading: locale === 'ar' ? 'الفاتورة' : 'Invoice',
    preheader: locale === 'ar' ? 'رابط الفاتورة الآمن' : 'Secure invoice link',
    bodyHtml,
    cta: {
      label: locale === 'ar' ? 'فتح الفاتورة' : 'Open invoice',
      href: invoiceUrl,
    },
  })

  return { subject, html, text }
}