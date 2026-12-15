import { greeting, paragraph, renderEmailLayout } from '@/email/layout'
import { escapeHtml } from '@/lib/escape-html'

export type PrivateLessonRejectedData = {
  fullName?: string
  offeringTitle?: string
  requestReference?: string
  customerRejectionReason?: string
  internalNotes?: string
}

export function privateLessonRejectedTemplate(
  locale: 'ar' | 'en',
  data: PrivateLessonRejectedData,
): { subject: string; html: string; text: string } {
  void data.internalNotes

  const name = data.fullName?.trim() || (locale === 'ar' ? 'عزيزتي' : 'there')
  const offering = escapeHtml(data.offeringTitle || (locale === 'ar' ? 'الدرس الخاص' : 'your private lesson'))
  const ref = data.requestReference ? escapeHtml(data.requestReference) : ''
  const reason = data.customerRejectionReason?.trim()
    ? escapeHtml(data.customerRejectionReason.trim().slice(0, 2000))
    : ''

  const subject =
    locale === 'ar' ? 'بخصوص طلب الدرس الخاص' : 'Regarding your private lesson request'

  const bodyHtml = paragraph(locale, [
    greeting(locale, name),
    locale === 'ar'
      ? `نشكرك على اهتمامك بـ <strong>${offering}</strong>. للأسف لا يمكننا قبول هذا الطلب حالياً.`
      : `Thank you for your interest in <strong>${offering}</strong>. Unfortunately we are unable to accept this request at this time.`,
    ref
      ? locale === 'ar'
        ? `رقم الطلب: <span style="direction:ltr;display:inline-block;">${ref}</span>`
        : `Reference: <span style="direction:ltr;display:inline-block;">${ref}</span>`
      : '',
    reason
      ? locale === 'ar'
        ? `ملاحظة: <span style="white-space:pre-wrap;">${reason}</span>`
        : `Note: <span style="white-space:pre-wrap;">${reason}</span>`
      : locale === 'ar'
        ? 'يمكنك دائماً التواصل معنا لخيارات أخرى تناسبك.'
        : 'You are always welcome to reach out for other options that may suit you.',
  ].filter(Boolean))

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    heading: locale === 'ar' ? 'بخصوص طلبك' : 'About your request',
    bodyHtml,
  })

  return { subject, html, text }
}