import { EMAIL_BRAND } from '@/email/brand'
import { supportEmailFooterHtml, supportEmailFooterText } from '@/lib/email-identity'
import { escapeHtml } from '@/lib/escape-html'

export type EmailLayoutOptions = {
  locale: 'ar' | 'en'
  subject: string
  preheader?: string
  heading: string
  bodyHtml: string
  cta?: { label: string; href: string }
  footerNote?: string
}

export function renderEmailLayout(options: EmailLayoutOptions): { html: string; text: string } {
  const { locale, subject, heading, bodyHtml, cta, preheader, footerNote } = options
  const dir = locale === 'ar' ? 'rtl' : 'ltr'
  const align = locale === 'ar' ? 'right' : 'left'
  const safeSubject = escapeHtml(subject)
  const safeHeading = escapeHtml(heading)
  const preheaderHtml = preheader
    ? `<span style="display:none!important;max-height:0;overflow:hidden;color:transparent;">${escapeHtml(preheader)}</span>`
    : ''

  const ctaHtml = cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:${locale === 'ar' ? '24px 0 0' : '24px 0 0'};">
        <tr><td>
          <a href="${escapeHtml(cta.href)}" style="display:inline-block;padding:14px 28px;background:${EMAIL_BRAND.burgundy};color:#ffffff;text-decoration:none;font-size:15px;letter-spacing:0.02em;border-radius:2px;">${escapeHtml(cta.label)}</a>
        </td></tr>
      </table>`
    : ''

  const footerHtml = footerNote ? escapeHtml(footerNote) : supportEmailFooterHtml(locale)
  const footerText = footerNote ?? supportEmailFooterText(locale)

  const html = `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="x-ua-compatible" content="ie=edge">
  <title>${safeSubject}</title>
</head>
<body style="margin:0;padding:0;background:${EMAIL_BRAND.cream};color:${EMAIL_BRAND.ink};font-family:Georgia,'Times New Roman',Times,serif;-webkit-text-size-adjust:100%;">
  ${preheaderHtml}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center" style="padding:32px 16px;">
      <table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border:1px solid ${EMAIL_BRAND.satin};">
        <tr><td style="padding:28px 24px;border-bottom:3px solid ${EMAIL_BRAND.champagne};text-align:${align};">
          <p style="margin:0;font-size:11px;letter-spacing:0.14em;color:${EMAIL_BRAND.burgundy};">SEHAM LATINO</p>
          <h1 style="margin:12px 0 0;font-size:22px;font-weight:normal;line-height:1.35;color:${EMAIL_BRAND.burgundy};">${safeHeading}</h1>
        </td></tr>
        <tr><td style="padding:24px;font-size:16px;line-height:1.65;text-align:${align};color:${EMAIL_BRAND.ink};">
          ${bodyHtml}
          ${ctaHtml}
        </td></tr>
        <tr><td style="padding:20px 24px;border-top:1px solid ${EMAIL_BRAND.satin};font-size:12px;line-height:1.5;color:${EMAIL_BRAND.muted};text-align:${align};">
          ${footerHtml}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`

  const textParts = [
    heading,
    '\n',
    stripTags(bodyHtml),
    cta ? `\n${cta.label}: ${cta.href}` : '',
    `\n\n${footerText}`,
  ]
  const text = textParts.filter(Boolean).join('')

  return { html, text }
}

function stripTags(fragment: string): string {
  return fragment
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim()
}

export function paragraph(locale: 'ar' | 'en', lines: string[]): string {
  return lines.map((line) => `<p style="margin:0 0 16px;">${line}</p>`).join('')
}

export function greeting(locale: 'ar' | 'en', name: string): string {
  const safe = escapeHtml(name)
  return locale === 'ar' ? `مرحباً ${safe}،` : `Hello ${safe},`
}