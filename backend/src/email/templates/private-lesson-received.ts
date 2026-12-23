import { detailPanel, proseBlock } from '@/email/components'
import { greeting, renderEmailLayout } from '@/email/layout'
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
  const name = data.fullName?.trim() || (locale === 'ar' ? 'صديقتنا' : 'there')
  const offering = escapeHtml(
    data.offeringTitle || (locale === 'ar' ? 'الدرس الخاص' : 'your private lesson'),
  )
  const ref = data.requestReference?.trim()
  const sessions =
    typeof data.sessionCount === 'number' && data.sessionCount > 0
      ? locale === 'ar'
        ? `${data.sessionCount} جلسة`
        : `${data.sessionCount} session${data.sessionCount === 1 ? '' : 's'}`
      : null

  const subject =
    locale === 'ar' ? 'وصلنا طلبك للدرس الخاص' : 'We received your private lesson request'

  const rows: { label: string; value: string; mono?: boolean }[] = []
  if (ref) {
    rows.push({
      label: locale === 'ar' ? 'رقم الطلب' : 'Request reference',
      value: escapeHtml(ref),
      mono: true,
    })
  }
  if (sessions) {
    rows.push({
      label: locale === 'ar' ? 'الجلسات' : 'Sessions',
      value: escapeHtml(sessions),
    })
  }

  const sessionNote = sessions
    ? locale === 'ar'
      ? ` لـ <strong>${offering}</strong> (${escapeHtml(sessions)}).`
      : ` for <strong>${offering}</strong> (${escapeHtml(sessions)}).`
    : locale === 'ar'
      ? ` لـ <strong>${offering}</strong>.`
      : ` for <strong>${offering}</strong>.`

  const bodyHtml =
    proseBlock(locale, [
      greeting(locale, name),
      locale === 'ar'
        ? `شكراً لتواصلك معنا. استلمنا طلبك${sessionNote}`
        : `Thank you for reaching out. We have your request${sessionNote}`,
      locale === 'ar'
        ? 'سهام تراجع التفاصيل وتواصل معكِ لتأكيد السعر والمواعيد. لا يُعتمد أي مبلغ قبل الاتفاق معكِ.'
        : 'Seham will review the details and contact you to confirm price and scheduling. Nothing is final until you agree.',
    ]) + detailPanel(locale, rows)

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    heading: locale === 'ar' ? 'طلبك لدينا' : 'Your request is with us',
    preheader:
      locale === 'ar' ? 'الخطوة التالية: المراجعة والتواصل' : 'Next: review and personal follow-up',
    bodyHtml,
  })

  return { subject, html, text }
}