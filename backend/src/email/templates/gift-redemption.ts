import { paragraph, renderEmailLayout } from '@/email/layout'
import { escapeHtml } from '@/lib/escape-html'

export function giftRedemptionTemplate(
  locale: 'ar' | 'en',
  data: { courseTitle?: string },
): { subject: string; html: string; text: string } {
  const course = escapeHtml(data.courseTitle || (locale === 'ar' ? 'دورتك' : 'your course'))
  const subject =
    locale === 'ar' ? 'تم تفعيل هديتك' : 'Your gift is now active'

  const bodyHtml = paragraph(locale, [
    locale === 'ar'
      ? `${course} أصبحت متاحة في مكتبتك.`
      : `${course} is now available in your library.`,
  ])

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    heading: escapeHtml(subject),
    bodyHtml,
  })

  return { subject, html, text }
}