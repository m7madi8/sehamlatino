import { greeting, paragraph, renderEmailLayout } from '@/email/layout'
import { escapeHtml } from '@/lib/escape-html'
import { normalizeSafePublicUrl } from '@/lib/safe-public-url'

export type GiftDeliveryData = {
  recipientName?: string
  senderName?: string
  /** Private gift landing page (carries the link secret). The redemption code is never emailed. */
  giftUrl?: string
  giftMessage?: string
}

export function giftDeliveryTemplate(
  locale: 'ar' | 'en',
  data: GiftDeliveryData,
  allowedOrigins: string[] = [],
): { subject: string; html: string; text: string } {
  const name = data.recipientName?.trim() || (locale === 'ar' ? 'أهلاً' : 'friend')
  const sender = data.senderName?.trim()
  const giftUrl = normalizeSafePublicUrl(data.giftUrl, allowedOrigins)
  const message = data.giftMessage?.trim()

  const subject =
    locale === 'ar' ? 'هدية من سهام لاتينو' : 'A gift from Seham Latino'

  const intro = sender
    ? locale === 'ar'
      ? `في هدية من سهام لاتينو، من <strong>${escapeHtml(sender)}</strong>.`
      : `<strong>${escapeHtml(sender)}</strong> sent you a gift from Seham Latino.`
    : locale === 'ar'
      ? 'تم تجهيز هديتك.'
      : 'Your gift is ready.'

  const lines = [
    greeting(locale, name),
    intro,
    message ? `<em>“${escapeHtml(message).replace(/\n/g, '<br>')}”</em>` : '',
    giftUrl
      ? locale === 'ar'
        ? 'فتح الهدية من الرابط الخاص أدناه — الرابط شخصي، ويُفضَّل عدم مشاركته.'
        : 'Open your gift from the private link below. The link is personal — please don’t share it.'
      : locale === 'ar'
        ? 'تفعيل التجربة يتم برمز الهدية داخل الحساب.'
        : 'Use your gift code in your account to activate the experience.',
  ].filter(Boolean)

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    heading: locale === 'ar' ? 'هدية بانتظار الفتح' : 'You received a gift',
    preheader: locale === 'ar' ? 'هدية من سهام لاتينو بانتظارك' : 'A Seham Latino gift is waiting for you',
    bodyHtml: paragraph(locale, lines),
    cta: giftUrl
      ? { label: locale === 'ar' ? 'فتح الهدية' : 'Open your gift', href: giftUrl }
      : undefined,
  })

  return { subject, html, text }
}
