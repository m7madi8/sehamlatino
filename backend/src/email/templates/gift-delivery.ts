import { escapeHtml } from '@/lib/escape-html'

const BRAND = {
  cream: '#F0E8D8',
  satin: '#DCC9BE',
  champagne: '#C9A46C',
  burgundy: '#5A1428',
  ink: '#14100F',
}

export function giftDeliveryTemplate(
  locale: 'ar' | 'en',
  data: { recipientName?: string },
): { subject: string; html: string; text: string } {
  const name = escapeHtml(data.recipientName?.trim() || (locale === 'ar' ? 'عزيزتي' : 'friend'))
  const subject =
    locale === 'ar' ? 'هدية من سهام لاتينو' : 'A gift from Seham Latino'

  const html = `<!DOCTYPE html>
<html lang="${locale}" dir="${locale === 'ar' ? 'rtl' : 'ltr'}">
<head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;background:${BRAND.cream};color:${BRAND.ink};font-family:Georgia,'Times New Roman',serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center" style="padding:32px 16px;">
      <table role="presentation" width="100%" style="max-width:520px;background:#fff;border:1px solid ${BRAND.satin};">
        <tr><td style="padding:28px 24px;border-bottom:3px solid ${BRAND.champagne};">
          <p style="margin:0;font-size:12px;letter-spacing:0.12em;color:${BRAND.burgundy};">SEHAM LATINO</p>
          <h1 style="margin:12px 0 0;font-size:22px;font-weight:normal;color:${BRAND.burgundy};">
            ${locale === 'ar' ? 'لديكِ هدية' : 'You received a gift'}
          </h1>
        </td></tr>
        <tr><td style="padding:24px;font-size:16px;line-height:1.6;">
          <p style="margin:0 0 16px;">${locale === 'ar' ? `مرحباً ${name}،` : `Hello ${name},`}</p>
          <p style="margin:0;">${
            locale === 'ar'
              ? 'تم تجهيز هديتك. استخدمي رمز الهدية في حسابك لتفعيل التجربة.'
              : 'Your gift is ready. Use your gift code in your account to activate the experience.'
          }</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`

  const text =
    locale === 'ar'
      ? `مرحباً ${data.recipientName || ''}\nتم تجهيز هديتك. استخدمي رمز الهدية في حسابك.`
      : `Hello ${data.recipientName || ''}\nYour gift is ready. Use your gift code in your account.`

  return { subject, html, text }
}