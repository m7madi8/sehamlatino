import { detailPanel, proseBlock } from '@/email/components'
import { greeting, renderEmailLayout } from '@/email/layout'
import { escapeHtml } from '@/lib/escape-html'

export type RegistrationReceivedData = {
  fullName?: string
  serviceTitle?: string
  lineItemTitle?: string
  packageLabel?: string
  requestReference?: string
}

export function registrationRequestReceivedTemplate(
  locale: 'ar' | 'en',
  data: RegistrationReceivedData,
): { subject: string; html: string; text: string } {
  const name = data.fullName?.trim() || (locale === 'ar' ? 'صديقتنا' : 'there')
  const service = escapeHtml(data.serviceTitle || (locale === 'ar' ? 'طلبك' : 'your request'))
  const packageLabel = data.packageLabel?.trim()
  const ref = data.requestReference?.trim()

  const subject =
    locale === 'ar' ? 'وصلنا طلب التسجيل' : 'We received your registration request'

  const rows: { label: string; value: string; mono?: boolean }[] = [
    {
      label: locale === 'ar' ? 'الخدمة' : 'Service',
      value: service,
    },
  ]
  if (packageLabel) {
    rows.push({
      label: locale === 'ar' ? 'الرزمة' : 'Package',
      value: escapeHtml(packageLabel),
    })
  }
  if (ref) {
    rows.push({
      label: locale === 'ar' ? 'رقم الطلب' : 'Request reference',
      value: escapeHtml(ref),
      mono: true,
    })
  }

  const bodyHtml = proseBlock(locale, [
    greeting(locale, name),
    locale === 'ar'
      ? `شكراً لثقتكِ. استلمنا طلب التسجيل لـ <strong>${service}</strong>${packageLabel ? ` — <strong>${escapeHtml(packageLabel)}</strong>` : ''}.`
      : `Thank you for reaching out. We received your registration for <strong>${service}</strong>${packageLabel ? ` — <strong>${escapeHtml(packageLabel)}</strong>` : ''}.`,
    locale === 'ar'
      ? 'طلبك الآن بانتظار مراجعة سهام. عند الموافقة سنرسل لكِ رابط الدفع الآمن والتفاصيل النهائية — لا حاجة لأي دفعة في هذه المرحلة.'
      : 'Your request is waiting for Seham’s review. Once approved, you will receive a secure payment link and final details — no payment is required at this step.',
  ]) + detailPanel(locale, rows)

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    heading: locale === 'ar' ? 'طلبك لدينا' : 'Request received',
    preheader:
      locale === 'ar' ? 'بانتظار مراجعة سهام' : 'Awaiting Seham’s review',
    bodyHtml,
  })

  return { subject, html, text }
}