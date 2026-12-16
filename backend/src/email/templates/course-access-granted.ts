import { greeting, paragraph, renderEmailLayout } from '@/email/layout'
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
  const name = data.customerName?.trim() || (locale === 'ar' ? 'عزيزتي' : 'there')
  const course = escapeHtml(data.courseTitle || (locale === 'ar' ? 'دورتك' : 'your course'))
  const libraryUrl = normalizeSafePublicUrl(data.libraryUrl, allowedOrigins)

  const subject = locale === 'ar' ? 'دورتك أصبحت متاحة' : 'Your course is ready'

  const bodyHtml = paragraph(locale, [
    greeting(locale, name),
    locale === 'ar'
      ? `تم تفعيل وصولك إلى <strong>${course}</strong>. يمكنك البدء من مكتبتك.`
      : `Your access to <strong>${course}</strong> is active. You can start from your library.`,
    locale === 'ar'
      ? 'افتحي الرابط أدناه للدخول مباشرة إلى الدورة.'
      : 'Open the link below to enter the course directly.',
  ])

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    heading: locale === 'ar' ? 'تم تفعيل الدورة' : 'Course access is active',
    preheader: locale === 'ar' ? 'الدورة جاهزة في مكتبتك' : 'The course is ready in your library',
    bodyHtml,
    cta: libraryUrl
      ? {
          label: locale === 'ar' ? 'الدخول إلى الدورة' : 'Enter the course',
          href: libraryUrl,
        }
      : undefined,
  })

  return { subject, html, text }
}
