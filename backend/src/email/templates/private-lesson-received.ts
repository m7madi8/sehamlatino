import { greeting, paragraph, renderEmailLayout } from '@/email/layout'
import { escapeHtml } from '@/lib/escape-html'

export type PrivateLessonReceivedData = {
  fullName?: string
  offeringTitle?: string
  sessionCount?: number
  requestReference?: string
}

export function privateLessonReceivedTemplate(
  locale: 'ar' | 'en',
  data: PrivateLessonReceivedData,
): { subject: string; html: string; text: string } {
  const name = data.fullName?.trim() || (locale === 'ar' ? 'عزيزتي' : 'there')
  const offering = escapeHtml(data.offeringTitle || (locale === 'ar' ? 'الدرس الخاص' : 'your private lesson'))
  const ref = escapeHtml(data.requestReference || '')
  const sessions =
    typeof data.sessionCount === 'number' && data.sessionCount > 0
      ? locale === 'ar'
        ? `${data.sessionCount} جلسة`
        : `${data.sessionCount} session${data.sessionCount === 1 ? '' : 's'}`
      : null

  const subject =
    locale === 'ar' ? 'استلمنا طلب الدرس الخاص' : 'We received your private lesson request'

  const bodyHtml = paragraph(locale, [
    greeting(locale, name),
    locale === 'ar'
      ? `شكراً لتواصلك مع سهام لاتينو. استلمنا طلبك لـ <strong>${offering}</strong>${sessions ? ` (${escapeHtml(sessions)})` : ''}.`
      : `Thank you for reaching out to Seham Latino. We received your request for <strong>${offering}</strong>${sessions ? ` (${escapeHtml(sessions)})` : ''}.`,
    ref
      ? locale === 'ar'
        ? `رقم طلبك: <span style="direction:ltr;display:inline-block;">${ref}</span>`
        : `Reference: <span style="direction:ltr;display:inline-block;">${ref}</span>`
      : '',
    locale === 'ar'
      ? 'الطلب قيد المراجعة. سنؤكد السعر والتفاصيل النهائية بعد الاتفاق — لا يُعتمد أي مبلغ قبل ذلك.'
      : 'Your request is under review. Final price and details will be confirmed after we align with you — no amount is final until then.',
  ].filter(Boolean))

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    heading: locale === 'ar' ? 'طلبك وصل إلينا' : 'Your request is with us',
    preheader:
      locale === 'ar' ? 'طلب الدرس الخاص قيد المراجعة' : 'Private lesson request under review',
    bodyHtml,
  })

  return { subject, html, text }
}