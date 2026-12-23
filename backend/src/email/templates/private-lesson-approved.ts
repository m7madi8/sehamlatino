import { EMAIL_BRAND } from '@/email/brand'
import { detailPanel, proseBlock } from '@/email/components'
import { formatMinorForEmail } from '@/email/format-money'
import { greeting, renderEmailLayout } from '@/email/layout'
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
  const name = data.fullName?.trim() || (locale === 'ar' ? 'صديقتنا' : 'there')
  const offering = escapeHtml(
    data.offeringTitle || (locale === 'ar' ? 'الدرس الخاص' : 'your private lesson'),
  )
  const ref = data.requestReference?.trim()
  const paymentUrl = normalizeSafePublicUrl(data.paymentUrl, allowedOrigins)
  const sessions =
    typeof data.sessionCount === 'number' && data.sessionCount > 0
      ? locale === 'ar'
        ? `${data.sessionCount} جلسة`
        : `${data.sessionCount} session${data.sessionCount === 1 ? '' : 's'}`
      : null

  const rows: { label: string; value: string; mono?: boolean }[] = []
  if (sessions) {
    rows.push({
      label: locale === 'ar' ? 'الجلسات' : 'Sessions',
      value: escapeHtml(sessions),
    })
  }
  if (
    typeof data.finalPriceMinor === 'number' &&
    data.finalPriceMinor > 0 &&
    data.currency
  ) {
    const display = escapeHtml(formatMinorForEmail(data.finalPriceMinor, data.currency, locale))
    rows.push({
      label: locale === 'ar' ? 'السعر المعتمد' : 'Approved price',
      value: `<strong>${display}</strong>`,
      mono: true,
    })
  }
  if (ref) {
    rows.push({
      label: locale === 'ar' ? 'رقم الطلب' : 'Request reference',
      value: escapeHtml(ref),
      mono: true,
    })
  }

  const agreement = data.agreementDetails?.trim()
    ? escapeHtml(data.agreementDetails.trim().slice(0, 2000))
    : ''

  const subject =
    locale === 'ar' ? 'تمت الموافقة على درسك الخاص' : 'Your private lesson is approved'

  const paymentNote =
    paymentUrl
      ? ''
      : locale === 'ar'
        ? 'عندما يصبح رابط الدفع جاهزاً، سنرسله لكِ — لا حاجة لأي إجراء الآن.'
        : 'When your secure payment link is ready, we will send it — no action is needed for now.'

  const lines = [
    greeting(locale, name),
    locale === 'ar'
      ? `يسرّنا إبلاغك بأن طلبك لـ <strong>${offering}</strong> حصل على موافقتنا.`
      : `We are pleased to confirm your request for <strong>${offering}</strong>.`,
    agreement
      ? locale === 'ar'
        ? `ما تم الاتفاق عليه:<br><span style="white-space:pre-wrap;color:${EMAIL_BRAND.ink};">${agreement}</span>`
        : `What we agreed:<br><span style="white-space:pre-wrap;color:${EMAIL_BRAND.ink};">${agreement}</span>`
      : '',
    paymentNote,
  ].filter(Boolean)

  const bodyHtml = proseBlock(locale, lines) + detailPanel(locale, rows)

  const { html, text } = renderEmailLayout({
    locale,
    subject,
    heading: locale === 'ar' ? 'تمت الموافقة' : 'Approved',
    preheader:
      locale === 'ar' ? 'تفاصيل درسك الخاص' : 'Your private lesson details',
    bodyHtml,
    cta: paymentUrl
      ? { label: locale === 'ar' ? 'إتمام الدفع' : 'Complete payment', href: paymentUrl }
      : undefined,
  })

  return { subject, html, text }
}