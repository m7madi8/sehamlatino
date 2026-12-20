import { greeting, paragraph, renderEmailLayout } from '@/email/layout'
import { escapeHtml } from '@/lib/escape-html'

export type GiftPurchaseConfirmationData = {
  customerName?: string
  recipientName?: string
  giftTitle?: string
  orderReference?: string
  giftReference?: string
  /** Meta accepted the template. This is not proof the recipient opened it. */
  deliveredViaWhatsApp?: boolean
  /** Claimed for send, provider has not confirmed acceptance yet. */
  whatsappSending?: boolean
  /** A failed attempt is queued for automatic retry. */
  whatsappRetrying?: boolean
  /** Gift email is in the outbox. Delivery is not confirmed. */
  deliveredViaEmail?: boolean
}

export function giftPurchaseConfirmationTemplate(
  locale: 'ar' | 'en',
  data: GiftPurchaseConfirmationData,
): { subject: string; html: string; text: string } {
  const name = data.customerName?.trim() || (locale === 'ar' ? 'أهلاً' : 'there')
  const recipient = escapeHtml(data.recipientName?.trim() || (locale === 'ar' ? 'مستلم الهدية' : 'your recipient'))
  const gift = escapeHtml(data.giftTitle || (locale === 'ar' ? 'الهدية' : 'the gift'))
  const orderRef = data.orderReference ? escapeHtml(data.orderReference) : ''
  const giftRef = data.giftReference ? escapeHtml(data.giftReference) : ''

  const subject = locale === 'ar' ? 'تم تأكيد هديتك' : 'Your gift is confirmed'

  const channelLine = data.deliveredViaWhatsApp
    ? locale === 'ar'
      ? `قبل واتساب رسالة الهدية إلى ${recipient}. هذا التأكيد لا يعني أنها وصلت.`
      : `WhatsApp accepted the gift message for ${recipient}. This confirmation does not mean it has arrived.`
    : data.whatsappSending
      ? locale === 'ar'
        ? `جارٍ إرسال رسالة واتساب إلى ${recipient}. لم يُؤكَّد التسليم بعد.`
        : `A WhatsApp message to ${recipient} is being sent. Delivery is not confirmed yet.`
      : data.whatsappRetrying
        ? locale === 'ar'
          ? `تعذّر إرسال واتساب إلى ${recipient}. سنعيد المحاولة تلقائياً.`
          : `WhatsApp to ${recipient} failed. We will retry automatically.`
        : data.deliveredViaEmail
          ? locale === 'ar'
            ? `وُضعت رسالة الهدية إلى ${recipient} في قائمة البريد. لم يُؤكَّد وصولها بعد.`
            : `The gift email to ${recipient} is queued. Arrival is not confirmed yet.`
          : locale === 'ar'
            ? `سنرسل الهدية إلى ${recipient} عندما تصبح قناة التسليم جاهزة. هذه الرسالة لا تعني أن الهدية وصلت.`
            : `We will send the gift to ${recipient} when the delivery channel is ready. This email does not mean it has arrived.`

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
        ? 'لأمان الهدية، لا نرسل رمز الاسترداد ضمن رسالة التأكيد — يظهر فقط لمستلم الهدية عند فتحها.'
        : 'For the gift’s security we never send the redemption code to you — it is revealed only to your recipient when they open their gift.',
    ].filter(Boolean),
  )

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    heading: locale === 'ar' ? 'شكراً على هذه الهدية' : 'Thank you for gifting',
    preheader: locale === 'ar' ? 'تأكيد شراء هدية' : 'Gift purchase confirmed',
    bodyHtml,
  })

  return { subject, html, text }
}
