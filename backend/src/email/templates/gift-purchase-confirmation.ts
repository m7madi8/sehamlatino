import { greeting, paragraph, renderEmailLayout } from '@/email/layout'
import { escapeHtml } from '@/lib/escape-html'

export type GiftPurchaseConfirmationData = {
  customerName?: string
  recipientName?: string
  giftTitle?: string
  orderReference?: string
  giftReference?: string
  /** Delivery channels attempted for the recipient (never contains links or codes). */
  deliveredViaWhatsApp?: boolean
  deliveredViaEmail?: boolean
}

export function giftPurchaseConfirmationTemplate(
  locale: 'ar' | 'en',
  data: GiftPurchaseConfirmationData,
): { subject: string; html: string; text: string } {
  const name = data.customerName?.trim() || (locale === 'ar' ? 'عزيزتي' : 'there')
  const recipient = escapeHtml(data.recipientName?.trim() || (locale === 'ar' ? 'المُهدى إليها' : 'your recipient'))
  const gift = escapeHtml(data.giftTitle || (locale === 'ar' ? 'الهدية' : 'the gift'))
  const orderRef = data.orderReference ? escapeHtml(data.orderReference) : ''
  const giftRef = data.giftReference ? escapeHtml(data.giftReference) : ''

  const subject = locale === 'ar' ? 'تم تأكيد هديتك' : 'Your gift is confirmed'

  const channels: string[] = []
  if (data.deliveredViaWhatsApp) channels.push(locale === 'ar' ? 'واتساب' : 'WhatsApp')
  if (data.deliveredViaEmail) channels.push(locale === 'ar' ? 'البريد الإلكتروني' : 'email')
  const channelLine = channels.length
    ? locale === 'ar'
      ? `نرسل الهدية الآن إلى ${recipient} عبر ${channels.join(' و')}.`
      : `We’re delivering the gift to ${recipient} via ${channels.join(' and ')}.`
    : locale === 'ar'
      ? `سنتواصل معك بخصوص تسليم الهدية إلى ${recipient}.`
      : `We’ll be in touch about delivering the gift to ${recipient}.`

  const bodyHtml = paragraph(
    locale,
    [
      greeting(locale, name),
      locale === 'ar'
        ? `تم استلام دفعتك بنجاح — <strong>${gift}</strong> أصبحت هدية جاهزة.`
        : `Your payment is confirmed — <strong>${gift}</strong> is now a gift ready to be opened.`,
      channelLine,
      orderRef
        ? locale === 'ar'
          ? `رقم الطلب: <span style="direction:ltr;display:inline-block;">${orderRef}</span>`
          : `Order reference: <span style="direction:ltr;display:inline-block;">${orderRef}</span>`
        : '',
      giftRef
        ? locale === 'ar'
          ? `مرجع الهدية: <span style="direction:ltr;display:inline-block;">${giftRef}</span>`
          : `Gift reference: <span style="direction:ltr;display:inline-block;">${giftRef}</span>`
        : '',
      locale === 'ar'
        ? 'لأمان الهدية، لا نرسل رمز الاسترداد إليك — يظهر فقط للمُهدى إليها عند فتح هديتها.'
        : 'For the gift’s security we never send the redemption code to you — it is revealed only to your recipient when they open their gift.',
    ].filter(Boolean),
  )

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    heading: locale === 'ar' ? 'شكراً لكرمك' : 'Thank you for gifting',
    preheader: locale === 'ar' ? 'تأكيد شراء هدية' : 'Gift purchase confirmed',
    bodyHtml,
  })

  return { subject, html, text }
}
