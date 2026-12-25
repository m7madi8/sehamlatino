import { resolveEmailLogoUrl } from '@/email/assets'
import { EMAIL_BRAND, EMAIL_LAYOUT } from '@/email/brand'
import { renderCta, renderLogoHeader } from '@/email/components'
import { supportEmailFooterHtml, supportEmailFooterText } from '@/lib/email-identity'
import { getEnv } from '@/lib/env'
import { escapeHtml } from '@/lib/escape-html'

export type EmailLayoutTone = 'default' | 'gift'

export type EmailLayoutOptions = {
  locale: 'ar' | 'en'
  subject: string
  preheader?: string
  heading: string
  bodyHtml: string
  cta?: { label: string; href: string }
  footerNote?: string
  tone?: EmailLayoutTone
  /** Optional band above body (HTML fragment, already escaped/safe) */
  introHtml?: string
}

export function renderEmailLayout(options: EmailLayoutOptions): { html: string; text: string } {
  const { locale, subject, heading, bodyHtml, cta, preheader, footerNote, tone = 'default', introHtml } =
    options
  const dir = locale === 'ar' ? 'rtl' : 'ltr'
  const align = locale === 'ar' ? 'right' : 'left'
  const safeSubject = escapeHtml(subject)
  const logoUrl = resolveEmailLogoUrl()
  const preheaderHtml = preheader
    ? `<div style="display:none!important;max-height:0;overflow:hidden;mso-hide:all;color:transparent;line-height:1px;opacity:0;">${escapeHtml(preheader)}&nbsp;&zwnj;&nbsp;</div>`
    : ''

  const outerBg = tone === 'gift' ? EMAIL_BRAND.warmIvory : EMAIL_BRAND.warmIvory
  const headerHtml = renderLogoHeader(locale, logoUrl, heading)
  const ctaHtml = renderCta(locale, cta)
  const replyTo = getEnv().EMAIL_REPLY_TO ?? null
  const footerHtml = footerNote ? escapeHtml(footerNote) : supportEmailFooterHtml(locale, { replyTo })
  const footerText = footerNote ?? supportEmailFooterText(locale, { replyTo })

  const fontStack =
    locale === 'ar'
      ? "'Segoe UI',Tahoma,Arial,'Helvetica Neue',Helvetica,sans-serif"
      : "Georgia,'Times New Roman',Times,serif"

  const html = `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="x-ua-compatible" content="ie=edge">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <title>${safeSubject}</title>
  <!--[if mso]>
  <noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript>
  <![endif]-->
  <style>
    @media only screen and (max-width: 600px) {
      .sl-email-shell { width: 100% !important; }
      .sl-email-pad { padding-left: 20px !important; padding-right: 20px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;width:100%!important;background-color:${outerBg};color:${EMAIL_BRAND.ink};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
  ${preheaderHtml}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${outerBg};">
    <tr><td align="center" style="padding:32px 12px;">
      <table role="presentation" class="sl-email-shell" width="${EMAIL_LAYOUT.maxWidth}" cellpadding="0" cellspacing="0" border="0" style="max-width:${EMAIL_LAYOUT.maxWidth}px;width:100%;background-color:${EMAIL_BRAND.card};border:1px solid ${EMAIL_BRAND.border};">
        <tr><td class="sl-email-pad" style="padding:${EMAIL_LAYOUT.contentPaddingY}px ${EMAIL_LAYOUT.contentPaddingX}px 12px;font-family:${fontStack};">
          ${headerHtml}
          ${introHtml ?? ''}
        </td></tr>
        <tr><td class="sl-email-pad" style="padding:8px ${EMAIL_LAYOUT.contentPaddingX}px 8px;font-family:${fontStack};text-align:${align};">
          ${bodyHtml}
          ${ctaHtml}
        </td></tr>
        <tr><td class="sl-email-pad" style="padding:24px ${EMAIL_LAYOUT.contentPaddingX}px ${EMAIL_LAYOUT.contentPaddingY}px;border-top:1px solid ${EMAIL_BRAND.border};font-size:13px;line-height:1.6;color:${EMAIL_BRAND.secondary};text-align:${align};font-family:${fontStack};">
          ${footerHtml}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`

  const textParts = [
    heading,
    '\n',
    introHtml ? `${stripTags(introHtml)}\n` : '',
    stripTags(bodyHtml),
    cta ? `\n${cta.label}: ${cta.href}` : '',
    `\n\n—\n${footerText}`,
  ]
  const text = textParts.filter((p) => p !== '').join('').replace(/\n{3,}/g, '\n\n').trim()

  return { html, text }
}

function stripTags(fragment: string): string {
  return fragment
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/tr>/gi, '\n')
    .replace(/<\/td>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, '\n')
    .trim()
}

/** @deprecated use proseBlock from components — kept for incremental template migration */
export function paragraph(locale: 'ar' | 'en', lines: string[]): string {
  const align = locale === 'ar' ? 'right' : 'left'
  return lines
    .map(
      (line) =>
        `<p style="margin:0 0 18px;font-size:16px;line-height:1.7;color:${EMAIL_BRAND.ink};text-align:${align};">${line}</p>`,
    )
    .join('')
}

export function greeting(locale: 'ar' | 'en', name: string): string {
  const safe = escapeHtml(name)
  return locale === 'ar' ? `مرحباً ${safe}،` : `Hello ${safe},`
}