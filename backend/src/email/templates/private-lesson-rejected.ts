import { detailPanel, proseBlock } from '@/email/components'
import { greeting, renderEmailLayout } from '@/email/layout'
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

  const name = data.fullName?.trim() || (locale === 'ar' ? 'صديقتنا' : 'there')
  const offering = escapeHtml(
    data.offeringTitle || (locale === 'ar' ? 'الدرس الخاص' : 'your private lesson'),
  )
  const ref = data.requestReference?.trim()
  const reason = data.customerRejectionReason?.trim()
    ? escapeHtml(data.customerRejectionReason.trim().slice(0, 2000))
    : ''

  const subject =
    locale === 'ar' ? 'بخصوص طلب الدرس الخاص' : 'About your private lesson request'

  const rows: { label: string; value: string; mono?: boolean }[] = []
  if (ref) {
    rows.push({
      label: locale === 'ar' ? 'رقم الطلب' : 'Request reference',
      value: escapeHtml(ref),
      mono: true,
    })
  }
  if (reason) {
    rows.push({
      label: locale === 'ar' ? 'ملاحظة' : 'Note',
      value: `<span style="white-space:pre-wrap;">${reason}</span>`,
    })
  }

  const bodyHtml =
    proseBlock(locale, [
      greeting(locale, name),
      locale === 'ar'
        ? `نقدّر اهتمامك بـ <strong>${offering}</strong>. للأسف لا نستطيع قبول هذا الطلب في الوقت الحالي.`
        : `We appreciate your interest in <strong>${offering}</strong>. Unfortunately we cannot accept this request at this time.`,
      reason
        ? ''
        : locale === 'ar'
          ? 'يسعدنا التواصل معكِ لخيارات أخرى قد تناسبكِ.'
          : 'We would be glad to suggest other options that may work for you.',
    ]) + detailPanel(locale, rows)

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    heading: locale === 'ar' ? 'بخصوص طلبك' : 'About your request',
    preheader:
      locale === 'ar' ? 'رد على طلب الدرس الخاص' : 'Private lesson request update',
    bodyHtml,
  })

  return { subject, html, text }
}