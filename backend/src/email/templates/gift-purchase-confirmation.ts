import { detailPanel, proseBlock } from '@/email/components'
import { greeting, renderEmailLayout } from '@/email/layout'
import { escapeHtml } from '@/lib/escape-html'

export type GiftPurchaseConfirmationData = {
  customerName?: string
  recipientName?: string
  giftTitle?: string
  orderReference?: string
  giftReference?: string
  deliveredViaWhatsApp?: boolean
  whatsappSending?: boolean
  whatsappRetrying?: boolean
  deliveredViaEmail?: boolean
}

export function giftPurchaseConfirmationTemplate(
  locale: 'ar' | 'en',
  data: GiftPurchaseConfirmationData,
): { subject: string; html: string; text: string } {
  const name = data.customerName?.trim() || (locale === 'ar' ? 'صديقتنا' : 'there')
  const recipient = escapeHtml(
    data.recipientName?.trim() || (locale === 'ar' ? 'مستلمة الهدية' : 'your recipient'),
  )
  const gift = escapeHtml(data.giftTitle || (locale === 'ar' ? 'الهدية' : 'your gift'))
  const orderRef = data.orderReference?.trim()
  const giftRef = data.giftReference?.trim()

  const subject = locale === 'ar' ? 'شكراً — هديتك باتت جاهزة' : 'Thank you — your gift is ready'

  const channelLine = data.deliveredViaWhatsApp
    ? locale === 'ar'
      ? `تمت الموافقة على إرسال رسالة واتساب إلى ${recipient}. هذا يعني أن مزود الخدمة قبل الطلب فقط — ولا يؤكد وصول الرسالة للمستلمة.`
      : `WhatsApp accepted the message for ${recipient}. That means the provider accepted the send only — it does not confirm delivery and does not mean it has arrived.`
    : data.whatsappSending
      ? locale === 'ar'
        ? `جارٍ إرسال رسالة واتساب إلى ${recipient}. لم يُؤكَّد التسليم بعد.`
        : `A WhatsApp message to ${recipient} is on its way. Delivery is not confirmed yet.`
      : data.whatsappRetrying
        ? locale === 'ar'
          ? `تعذّر إرسال واتساب إلى ${recipient} في المحاولة الأخيرة. سنحاول تلقائياً مرة أخرى.`
          : `WhatsApp could not reach ${recipient} on the last attempt. We will retry automatically.`
        : data.deliveredViaEmail
          ? locale === 'ar'
            ? `وُضعت رسالة البريد إلى ${recipient} في قائمة الإرسال. لم يُؤكَّد وصولها بعد.`
            : `The gift email to ${recipient} is queued for delivery. Arrival is not confirmed yet.`
          : locale === 'ar'
            ? `سنرسل الهدية إلى ${recipient} حالما تكون قناة الإرسال جاهزة. هذه الرسالة لا تعني أن الهدية وصلت.`
            : `We will send the gift to ${recipient} as soon as the delivery channel is ready. This message does not mean the gift has arrived.`

  const rows: { label: string; value: string; mono?: boolean }[] = []
  if (orderRef) {
    rows.push({
      label: locale === 'ar' ? 'رقم الطلب' : 'Order reference',
      value: escapeHtml(orderRef),
      mono: true,
    })
  }
  if (giftRef) {
    rows.push({
      label: locale === 'ar' ? 'مرجع الهدية' : 'Gift reference',
      value: escapeHtml(giftRef),
      mono: true,
    })
  }

  const bodyHtml =
    proseBlock(locale, [
      greeting(locale, name),
      locale === 'ar'
        ? `شكراً لثقتك. تم تأكيد شراء <strong>${gift}</strong>، وهي جاهزة لـ ${recipient}.`
        : `Thank you for your trust. <strong>${gift}</strong> is confirmed and ready for ${recipient}.`,
      channelLine,
      locale === 'ar'
        ? 'لحماية الهدية، لا نرسل رمز الاسترداد في رسالة التأكيد — يظهر للمستلمة فقط عند فتحها.'
        : 'To keep the gift secure, we never include the redemption code here — only your recipient sees it when they open the gift.',
    ]) + detailPanel(locale, rows)

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    tone: 'gift',
    heading: locale === 'ar' ? 'هدية أُعدّت بعناية' : 'Your gift is prepared',
    preheader: locale === 'ar' ? 'تأكيد شراء هدية' : 'Gift purchase confirmation',
    bodyHtml,
  })

  return { subject, html, text }
}