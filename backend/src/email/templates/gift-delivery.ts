import { giftIntroBand, giftMessageQuote, proseBlock } from '@/email/components'
import { greeting, renderEmailLayout } from '@/email/layout'
import { escapeHtml } from '@/lib/escape-html'
import { normalizeSafePublicUrl } from '@/lib/safe-public-url'

export type GiftDeliveryData = {
  recipientName?: string
  senderName?: string
  giftUrl?: string
  giftMessage?: string
}

export function giftDeliveryTemplate(
  locale: 'ar' | 'en',
  data: GiftDeliveryData,
  allowedOrigins: string[] = [],
): { subject: string; html: string; text: string } {
  const name = data.recipientName?.trim() || (locale === 'ar' ? 'صديقتنا' : 'friend')
  const sender = data.senderName?.trim()
  const giftUrl = normalizeSafePublicUrl(data.giftUrl, allowedOrigins)
  const message = data.giftMessage?.trim()

  const subject =
    locale === 'ar' ? 'لديك هدية بانتظارك' : 'You have a gift waiting'

  const intro = sender
    ? locale === 'ar'
      ? `<strong>${escapeHtml(sender)}</strong> أرسلت لك هدية من سهام لاتينو.`
      : `<strong>${escapeHtml(sender)}</strong> sent you a gift from Seham Latino.`
    : locale === 'ar'
      ? 'أُعدّت لك هدية من سهام لاتينو.'
      : 'A gift from Seham Latino is ready for you.'

  const messageHtml = message
    ? giftMessageQuote(locale, `“${escapeHtml(message).replace(/\n/g, '<br>')}”`)
    : ''

  const bodyHtml =
    proseBlock(locale, [
      greeting(locale, name),
      intro,
      giftUrl
        ? locale === 'ar'
          ? 'افتحي الرابط الشخصي أدناه لاستلام هديتك. الرابط خاص بك — يُفضَّل عدم مشاركته.'
          : 'Open your personal link below to receive your gift. This link is yours alone — please keep it private.'
        : locale === 'ar'
          ? 'يمكنك تفعيل الهدية من حسابك في الأكاديمية.'
          : 'You can activate your gift from your academy account.',
    ]) + messageHtml

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    tone: 'gift',
    heading: locale === 'ar' ? 'هدية لك' : 'A gift for you',
    introHtml: giftIntroBand(locale),
    preheader:
      locale === 'ar' ? 'افتحي هديتك بهدوء' : 'Open your gift when you are ready',
    bodyHtml,
    cta: giftUrl
      ? { label: locale === 'ar' ? 'فتح الهدية' : 'Open your gift', href: giftUrl }
      : undefined,
  })

  return { subject, html, text }
}