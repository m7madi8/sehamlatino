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
  productTitle?: string
  packageLabel?: string
  registrationRequestReference?: string
  isRegistrationOrder?: boolean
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

  const isRegistration = data.isRegistrationOrder === true
  const subject = isRegistration
    ? locale === 'ar'
      ? 'تم الدفع بنجاح — الفاتورة مرفقة'
      : 'Payment confirmed — invoice attached'
    : locale === 'ar'
      ? 'فاتورتك من سهام لاتينو'
      : 'Your Seham Latino invoice'

  const rows: { label: string; value: string; mono?: boolean }[] = []
  if (invNo) {
    rows.push({
      label: locale === 'ar' ? 'رقم الفاتورة' : 'Invoice number',
      value: escapeHtml(invNo),
      mono: true,
    })
  }
  if (data.registrationRequestReference?.trim()) {
    rows.push({
      label: locale === 'ar' ? 'رقم طلب التسجيل' : 'Registration reference',
      value: escapeHtml(data.registrationRequestReference.trim()),
      mono: true,
    })
  }
  if (data.productTitle?.trim()) {
    rows.push({
      label: locale === 'ar' ? 'الخدمة' : 'Service',
      value: escapeHtml(data.productTitle.trim()),
    })
  }
  if (data.packageLabel?.trim()) {
    rows.push({
      label: locale === 'ar' ? 'الرزمة' : 'Package',
      value: escapeHtml(data.packageLabel.trim()),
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
      isRegistration
        ? locale === 'ar'
          ? 'تم استلام دفعتك بنجاح. مرفقة فاتورتك بصيغة PDF، ويمكنك أيضاً فتح نسخة آمنة من الرابط أدناه.'
          : 'Your payment was received successfully. Your invoice PDF is attached, and you can also open a secure copy from the link below.'
        : locale === 'ar'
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
      label: isRegistration
        ? locale === 'ar'
          ? 'تحميل الفاتورة بصيغة PDF'
          : 'Download invoice PDF'
        : locale === 'ar'
          ? 'فتح الفاتورة'
          : 'Open invoice',
      href: invoiceUrl,
    },
  })

  return { subject, html, text }
}
