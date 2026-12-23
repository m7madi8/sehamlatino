import { proseBlock } from '@/email/components'
import { greeting, renderEmailLayout } from '@/email/layout'
import { escapeHtml } from '@/lib/escape-html'
import { normalizeSafePublicUrl } from '@/lib/safe-public-url'

export type CourseAccessGrantedData = {
  customerName?: string
  courseTitle?: string
  libraryUrl?: string
}

export function courseAccessGrantedTemplate(
  locale: 'ar' | 'en',
  data: CourseAccessGrantedData,
  allowedOrigins: string[],
): { subject: string; html: string; text: string } {
  const name = data.customerName?.trim() || (locale === 'ar' ? 'صديقتنا' : 'there')
  const course = escapeHtml(data.courseTitle || (locale === 'ar' ? 'دورتك' : 'your course'))
  const libraryUrl = normalizeSafePublicUrl(data.libraryUrl, allowedOrigins)

  const subject = locale === 'ar' ? 'دورتك جاهزة للمشاهدة' : 'Your course is ready to watch'

  const bodyHtml = proseBlock(locale, [
    greeting(locale, name),
    locale === 'ar'
      ? `أصبح وصولك إلى <strong>${course}</strong> مفعّلاً. يمكنك البدء الآن من مكتبتك — الدروس في انتظارك.`
      : `<strong>${course}</strong> is now active in your library. You can start watching whenever you are ready.`,
    locale === 'ar'
      ? 'اضغطي الزر أدناه للدخول مباشرة إلى الدورة.'
      : 'Use the button below to open your course.',
  ])

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    heading: locale === 'ar' ? 'حان وقت الرقص' : 'Time to begin',
    preheader: locale === 'ar' ? 'الدورة في مكتبتك' : 'Your course is in your library',
    bodyHtml,
    cta: libraryUrl
      ? {
          label: locale === 'ar' ? 'فتح الدورة' : 'Open your course',
          href: libraryUrl,
        }
      : undefined,
  })

  return { subject, html, text }
}