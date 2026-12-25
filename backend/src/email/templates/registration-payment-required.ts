import { EMAIL_BRAND } from '@/email/brand'
import { detailPanel, proseBlock } from '@/email/components'
import { formatMinorForEmail } from '@/email/format-money'
import { greeting, renderEmailLayout } from '@/email/layout'
import type { DisplayCurrency } from '@/lib/catalog-currency'
import { escapeHtml } from '@/lib/escape-html'
import { safeValidatePaymentCheckoutUrl } from '@/lib/validate-payment-url'

function safeRegistrationPaymentUrl(value: string | undefined): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    if (url.origin === 'https://www.sehamlatino.co' && !url.search && !url.hash && /^\/pay\/[a-f\d]{64}$/i.test(url.pathname)) {
      return url.toString()
    }
  } catch { return null }
  return safeValidatePaymentCheckoutUrl(value)
}

export type RegistrationPaymentRequiredData = {
  fullName?: string
  serviceTitle?: string
  lineItemTitle?: string
  packageLabel?: string
  subtotalMinor?: number
  discountMinor?: number
  totalMinor?: number
  finalPriceMinor?: number
  currency?: DisplayCurrency
  promoCode?: string
  requestReference?: string
  orderReference?: string
  paymentUrl?: string
  agreementDetails?: string
  isReminder?: boolean
}

function moneyCell(minor: number | undefined, currency: DisplayCurrency | undefined, locale: 'ar' | 'en') {
  if (minor == null || !currency || minor < 0) return '—'
  return escapeHtml(formatMinorForEmail(minor, currency, locale))
}

export function registrationPaymentRequiredTemplate(
  locale: 'ar' | 'en',
  data: RegistrationPaymentRequiredData,
  allowedOrigins: string[],
): { subject: string; html: string; text: string } {
  const name = data.fullName?.trim() || (locale === 'ar' ? 'صديقتنا' : 'there')
  const service = escapeHtml(data.serviceTitle || (locale === 'ar' ? 'خدمتك' : 'your service'))
  const packageLabel = data.packageLabel?.trim()
  const lineItem = data.lineItemTitle?.trim()
  // Validate payment URL against trusted Hyp origins only
  const paymentUrl = safeRegistrationPaymentUrl(data.paymentUrl)
  const currency = data.currency
  const totalMinor = data.totalMinor ?? data.finalPriceMinor
  const subtotalMinor = data.subtotalMinor ?? totalMinor
  const discountMinor = data.discountMinor ?? 0
  const promo = data.promoCode?.trim().toUpperCase()
  const ref = data.requestReference?.trim()
  const orderRef = data.orderReference?.trim()
  const isReminder = data.isReminder === true

  const subject = isReminder
    ? locale === 'ar'
      ? 'تذكير: إتمام الدفع — سهام لاتينو'
      : 'Reminder: complete your payment — Seham Latino'
    : locale === 'ar'
      ? 'تمت الموافقة — يمكنكِ إتمام الدفع'
      : 'Approved — complete your payment'

  const rows: { label: string; value: string; mono?: boolean }[] = []
  rows.push({
    label: locale === 'ar' ? 'الخدمة' : 'Service',
    value: service,
  })
  if (lineItem && lineItem !== data.serviceTitle) {
    rows.push({
      label: locale === 'ar' ? 'الدرس / البرنامج' : 'Lesson / program',
      value: escapeHtml(lineItem),
    })
  }
  if (packageLabel) {
    rows.push({
      label: locale === 'ar' ? 'الرزمة' : 'Package',
      value: escapeHtml(packageLabel),
    })
  }
  if (typeof subtotalMinor === 'number' && currency && discountMinor > 0) {
    rows.push({
      label: locale === 'ar' ? 'السعر الأصلي' : 'Subtotal',
      value: moneyCell(subtotalMinor, currency, locale),
      mono: true,
    })
    if (promo) {
      rows.push({
        label: locale === 'ar' ? 'كود الخصم' : 'Promo code',
        value: escapeHtml(promo),
        mono: true,
      })
    }
    rows.push({
      label: locale === 'ar' ? 'قيمة الخصم' : 'Discount',
      value: `− ${moneyCell(discountMinor, currency, locale)}`,
      mono: true,
    })
  }
  if (typeof totalMinor === 'number' && currency) {
    rows.push({
      label: locale === 'ar' ? 'المبلغ المستحق' : 'Amount due',
      value: `<strong>${moneyCell(totalMinor, currency, locale)}</strong>`,
      mono: true,
    })
  }
  if (ref) {
    rows.push({
      label: locale === 'ar' ? 'رقم طلب التسجيل' : 'Registration reference',
      value: escapeHtml(ref),
      mono: true,
    })
  }
  if (orderRef) {
    rows.push({
      label: locale === 'ar' ? 'رقم الطلب التجاري' : 'Order reference',
      value: escapeHtml(orderRef),
      mono: true,
    })
  }

  const agreement = data.agreementDetails?.trim()
    ? escapeHtml(data.agreementDetails.trim().slice(0, 2000))
    : ''

  const intro =
    isReminder
      ? locale === 'ar'
        ? `تذكير بسيط: رابط الدفع لطلبك لا يزال متاحاً.`
        : `A quick reminder: your payment link is still available.`
      : locale === 'ar'
        ? `يسرّنا إبلاغكِ بأن طلبك لـ <strong>${service}</strong> حصل على موافقة سهام. الخطوة التالية هي إتمام الدفع الآمن أدناه.`
        : `Great news — your request for <strong>${service}</strong> is approved. Your next step is secure payment below.`

  const backupLink = paymentUrl
    ? locale === 'ar'
      ? `إن لم يعمل الزر، انسخي هذا الرابط إلى المتصفح:<br><a href="${escapeHtml(paymentUrl)}" style="color:${EMAIL_BRAND.burgundy};word-break:break-all;">${escapeHtml(paymentUrl)}</a>`
      : `If the button does not work, copy this link:<br><a href="${escapeHtml(paymentUrl)}" style="color:${EMAIL_BRAND.burgundy};word-break:break-all;">${escapeHtml(paymentUrl)}</a>`
    : ''

  const lines = [greeting(locale, name), intro]
  if (agreement) {
    lines.push(
      locale === 'ar'
        ? `ملاحظات من سهام:<br><span style="white-space:pre-wrap;color:${EMAIL_BRAND.ink};">${agreement}</span>`
        : `Notes from Seham:<br><span style="white-space:pre-wrap;color:${EMAIL_BRAND.ink};">${agreement}</span>`,
    )
  }
  if (backupLink) lines.push(backupLink)

  const bodyHtml = proseBlock(locale, lines) + detailPanel(locale, rows)

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    heading: isReminder
      ? locale === 'ar'
        ? 'تذكير بالدفع'
        : 'Payment reminder'
      : locale === 'ar'
        ? 'جاهز للدفع'
        : 'Ready to pay',
    preheader:
      locale === 'ar' ? 'رابط دفع آمن من Hyp' : 'Secure Hyp payment link',
    bodyHtml,
    cta: paymentUrl
      ? { label: locale === 'ar' ? 'إتمام الدفع' : 'Complete payment', href: paymentUrl }
      : undefined,
  })

  return { subject, html, text }
}
