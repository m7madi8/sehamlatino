import { greeting, paragraph, renderEmailLayout } from '@/email/layout'
import { escapeHtml } from '@/lib/escape-html'
import { normalizeSafePublicUrl } from '@/lib/safe-public-url'

export type OrderConfirmationData = {
  customerName?: string
  courseTitle?: string
  orderReference?: string
  libraryUrl?: string
}

export function orderConfirmationTemplate(
  locale: 'ar' | 'en',
  data: OrderConfirmationData,
  allowedOrigins: string[],
): { subject: string; html: string; text: string } {
  const name = data.customerName?.trim() || (locale === 'ar' ? 'عزيزتي' : 'there')
  const course = escapeHtml(data.courseTitle || (locale === 'ar' ? 'دورتك' : 'your course'))
  const ref = data.orderReference ? escapeHtml(data.orderReference) : ''
  const libraryUrl = normalizeSafePublicUrl(data.libraryUrl, allowedOrigins)

  const subject = locale === 'ar' ? 'شكراً لشرائك — دورتك جاهزة' : 'Thank you for your purchase'

  const bodyHtml = paragraph(locale, [
    greeting(locale, name),
    locale === 'ar'
      ? `تم تأكيد شراء <strong>${course}</strong> بنجاح. نتمنى لكِ رحلة تعليم ممتعة مليئة بالأناقة والحركة.`
      : `Your purchase of <strong>${course}</strong> is confirmed. We hope you enjoy an inspiring learning journey.`,
    ref
      ? locale === 'ar'
        ? `رقم الطلب: <span style="direction:ltr;display:inline-block;">${ref}</span>`
        : `Order reference: <span style="direction:ltr;display:inline-block;">${ref}</span>`
      : '',
    locale === 'ar'
      ? 'يمكنك الوصول إلى الدورة من مكتبتك في أي وقت.'
      : 'You can access the course from your library at any time.',
  ].filter(Boolean))

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    heading: locale === 'ar' ? 'مرحباً بكِ في دورتك' : 'Welcome to your course',
    preheader: locale === 'ar' ? 'تأكيد شراء الدورة' : 'Course purchase confirmed',
    bodyHtml,
    cta: libraryUrl
      ? {
          label: locale === 'ar' ? 'فتح المكتبة' : 'Open my library',
          href: libraryUrl,
        }
      : undefined,
  })

  return { subject, html, text }
}