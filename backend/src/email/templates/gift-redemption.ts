import { escapeHtml } from '@/lib/escape-html'

export function giftRedemptionTemplate(
  locale: 'ar' | 'en',
  data: { courseTitle?: string },
): { subject: string; html: string; text: string } {
  const course = escapeHtml(data.courseTitle || (locale === 'ar' ? 'دورتك' : 'your course'))
  const subject =
    locale === 'ar' ? 'تم تفعيل هديتك' : 'Your gift is now active'

  const html = `<!DOCTYPE html>
<html lang="${locale}" dir="${locale === 'ar' ? 'rtl' : 'ltr'}">
<body style="margin:0;background:#F0E8D8;color:#14100F;font-family:Georgia,serif;">
  <div style="max-width:520px;margin:32px auto;padding:24px;background:#fff;border:1px solid #DCC9BE;">
    <p style="color:#5A1428;margin:0 0 12px;">SEHAM LATINO</p>
    <h1 style="font-size:22px;font-weight:normal;color:#5A1428;margin:0 0 16px;">${escapeHtml(subject)}</h1>
    <p style="line-height:1.6;margin:0;">${
      locale === 'ar'
        ? `${course} أصبحت متاحة في مكتبتك.`
        : `${course} is now available in your library.`
    }</p>
  </div>
</body></html>`

  const text =
    locale === 'ar'
      ? `تم تفعيل هديتك. ${data.courseTitle || ''} متاحة في مكتبتك.`
      : `Your gift is active. ${data.courseTitle || ''} is in your library.`

  return { subject, html, text }
}