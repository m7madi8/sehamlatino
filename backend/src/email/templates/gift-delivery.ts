import { greeting, paragraph, renderEmailLayout } from '@/email/layout'
import { escapeHtml } from '@/lib/escape-html'

export function giftDeliveryTemplate(
  locale: 'ar' | 'en',
  data: { recipientName?: string },
): { subject: string; html: string; text: string } {
  const name = data.recipientName?.trim() || (locale === 'ar' ? 'عزيزتي' : 'friend')
  const subject =
    locale === 'ar' ? 'هدية من سهام لاتينو' : 'A gift from Seham Latino'

  const bodyHtml = paragraph(locale, [
    greeting(locale, name),
    locale === 'ar'
      ? 'تم تجهيز هديتك. استخدمي رمز الهدية في حسابك لتفعيل التجربة.'
      : 'Your gift is ready. Use your gift code in your account to activate the experience.',
  ])

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    heading: locale === 'ar' ? 'لديكِ هدية' : 'You received a gift',
    bodyHtml,
  })

  return { subject, html, text }
}