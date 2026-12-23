import { proseBlock } from '@/email/components'
import { greeting, renderEmailLayout } from '@/email/layout'
import { escapeHtml } from '@/lib/escape-html'
import { normalizeSafePublicUrl } from '@/lib/safe-public-url'

export function giftRedemptionTemplate(
  locale: 'ar' | 'en',
  data: { courseTitle?: string; libraryUrl?: string },
  allowedOrigins: string[] = [],
): { subject: string; html: string; text: string } {
  const course = escapeHtml(data.courseTitle || (locale === 'ar' ? 'دورتك' : 'your course'))
  const libraryUrl = normalizeSafePublicUrl(data.libraryUrl, allowedOrigins)

  const subject =
    locale === 'ar' ? 'هديتك أصبحت في مكتبتك' : 'Your gift is in your library'

  const bodyHtml = proseBlock(locale, [
    greeting(locale, locale === 'ar' ? 'صديقتنا' : 'there'),
    locale === 'ar'
      ? `<strong>${course}</strong> أصبحت متاحة في مكتبتك. نتمنى لكِ رحلة جميلة.`
      : `<strong>${course}</strong> is now in your library. We hope you enjoy every step.`,
  ])

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    heading: locale === 'ar' ? 'أهلاً بكِ' : 'Welcome',
    preheader: locale === 'ar' ? 'ابدئي من مكتبتك' : 'Start from your library',
    bodyHtml,
    cta: libraryUrl
      ? { label: locale === 'ar' ? 'الذهاب إلى المكتبة' : 'Go to your library', href: libraryUrl }
      : undefined,
  })

  return { subject, html, text }
}