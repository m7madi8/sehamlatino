import { formatMinorForEmail } from '@/email/format-money'
import { greeting, paragraph, renderEmailLayout } from '@/email/layout'
import type { DisplayCurrency } from '@/lib/catalog-currency'
import { escapeHtml } from '@/lib/escape-html'
import { normalizeSafePublicUrl } from '@/lib/safe-public-url'

export type PrivateLessonApprovedData = {
  fullName?: string
  offeringTitle?: string
  sessionCount?: number
  finalPriceMinor?: number
  currency?: DisplayCurrency
  agreementDetails?: string
  requestReference?: string
  paymentUrl?: string
}

export function privateLessonApprovedTemplate(
  locale: 'ar' | 'en',
  data: PrivateLessonApprovedData,
  allowedOrigins: string[],
): { subject: string; html: string; text: string } {
  const name = data.fullName?.trim() || (locale === 'ar' ? 'عزيزتي' : 'there')
  const offering = escapeHtml(data.offeringTitle || (locale === 'ar' ? 'الدرس الخاص' : 'your private lesson'))
  const ref = data.requestReference ? escapeHtml(data.requestReference) : ''
  const sessions =
    typeof data.sessionCount === 'number' && data.sessionCount > 0
      ? locale === 'ar'
        ? `${data.sessionCount} جلسة`
        : `${data.sessionCount} session${data.sessionCount === 1 ? '' : 's'}`
      : null

  let priceLine = ''
  if (
    typeof data.finalPriceMinor === 'number' &&
    data.finalPriceMinor > 0 &&
    data.currency
  ) {
    const display = escapeHtml(formatMinorForEmail(data.finalPriceMinor, data.currency))
    priceLine =
      locale === 'ar'
        ? `السعر المعتمد: <strong>${display}</strong> (${escapeHtml(data.currency)}).`
        : `Approved price: <strong>${display}</strong> (${escapeHtml(data.currency)}).`
  }

  const agreement =
    data.agreementDetails?.trim() ?
      escapeHtml(data.agreementDetails.trim().slice(0, 2000))
    : ''

  const paymentUrl = normalizeSafePublicUrl(data.paymentUrl, allowedOrigins)

  const subject = locale === 'ar' ? 'تمت الموافقة على طلب الدرس الخاص' : 'Your private lesson request is approved'

  const paymentNote =
    paymentUrl
      ? ''
      : locale === 'ar'
        ? 'رابط الدفع الآمن سيُرسل إليكِ عند تفعيله — لا حاجة لأي إجراء إضافي الآن.'
        : 'A secure payment link will be sent when it becomes available — no action is needed right now.'

  const bodyHtml = paragraph(locale, [
    greeting(locale, name),
    locale === 'ar'
      ? `يسعدنا إبلاغك بأن طلبك لـ <strong>${offering}</strong> تمت الموافقة عليه.`
      : `We are pleased to let you know your request for <strong>${offering}</strong> has been approved.`,
    sessions
      ? locale === 'ar'
        ? `عدد الجلسات: ${escapeHtml(sessions)}.`
        : `Sessions: ${escapeHtml(sessions)}.`
      : '',
    priceLine,
    ref
      ? locale === 'ar'
        ? `رقم الطلب: <span style="direction:ltr;display:inline-block;">${ref}</span>`
        : `Reference: <span style="direction:ltr;display:inline-block;">${ref}</span>`
      : '',
    agreement
      ? locale === 'ar'
        ? `تفاصيل الاتفاق:<br><span style="white-space:pre-wrap;">${agreement}</span>`
        : `Agreement details:<br><span style="white-space:pre-wrap;">${agreement}</span>`
      : '',
    paymentNote,
  ].filter(Boolean))

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    heading: locale === 'ar' ? 'موافقة على طلبك' : 'Request approved',
    preheader: locale === 'ar' ? 'تفاصيل الدرس الخاص المعتمدة' : 'Approved private lesson details',
    bodyHtml,
    cta: paymentUrl
      ? {
          label: locale === 'ar' ? 'إتمام الدفع' : 'Complete payment',
          href: paymentUrl,
        }
      : undefined,
  })

  return { subject, html, text }
}