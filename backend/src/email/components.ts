import { EMAIL_BRAND, EMAIL_LAYOUT } from '@/email/brand'
import { escapeHtml } from '@/lib/escape-html'

export type DetailRow = { label: string; value: string; mono?: boolean }

export function proseBlock(locale: 'ar' | 'en', lines: string[]): string {
  const align = locale === 'ar' ? 'right' : 'left'
  return lines
    .filter(Boolean)
    .map(
      (line) =>
        `<p style="margin:0 0 18px;font-size:16px;line-height:1.7;color:${EMAIL_BRAND.ink};text-align:${align};">${line}</p>`,
    )
    .join('')
}

export function detailPanel(locale: 'ar' | 'en', rows: DetailRow[]): string {
  if (!rows.length) return ''
  const align = locale === 'ar' ? 'right' : 'left'
  const cells = rows
    .map((row) => {
      const valueStyle = row.mono
        ? `direction:ltr;display:inline-block;text-align:left;font-variant-numeric:tabular-nums;`
        : ''
      return `<tr>
        <td style="padding:10px 0;border-bottom:1px solid ${EMAIL_BRAND.border};font-size:13px;color:${EMAIL_BRAND.secondary};text-align:${align};vertical-align:top;width:42%;">${escapeHtml(row.label)}</td>
        <td style="padding:10px 0;border-bottom:1px solid ${EMAIL_BRAND.border};font-size:15px;color:${EMAIL_BRAND.ink};text-align:${align};vertical-align:top;"><span style="${valueStyle}">${row.value}</span></td>
      </tr>`
    })
    .join('')
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px;border-collapse:collapse;">
    ${cells}
  </table>`
}

export function giftMessageQuote(locale: 'ar' | 'en', messageHtml: string): string {
  if (!messageHtml) return ''
  const align = locale === 'ar' ? 'right' : 'left'
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px;">
    <tr><td style="padding:16px 18px;background:${EMAIL_BRAND.giftAccent};border-inline-start:3px solid ${EMAIL_BRAND.champagne};text-align:${align};font-size:16px;line-height:1.65;color:${EMAIL_BRAND.ink};font-style:italic;">
      ${messageHtml}
    </td></tr>
  </table>`
}

export function giftIntroBand(locale: 'ar' | 'en'): string {
  const copy =
    locale === 'ar'
      ? 'هدية من سهام لاتينو'
      : 'A Seham Latino gift'
  return `<p style="margin:0 0 20px;font-size:12px;letter-spacing:0.18em;text-transform:uppercase;color:${EMAIL_BRAND.burgundy};text-align:center;">${escapeHtml(copy)}</p>`
}

export function renderLogoHeader(locale: 'ar' | 'en', logoUrl: string | null, heading: string): string {
  const align = locale === 'ar' ? 'right' : 'left'
  const safeHeading = escapeHtml(heading)
  const logoCell = logoUrl
    ? `<img src="${escapeHtml(logoUrl)}" width="${EMAIL_LAYOUT.logoWidth}" height="${EMAIL_LAYOUT.logoHeight}" alt="Seham Latino" style="display:block;border:0;outline:none;text-decoration:none;max-width:${EMAIL_LAYOUT.logoWidth}px;height:auto;margin:0 auto 20px;"/>`
    : `<p style="margin:0 0 20px;font-size:11px;letter-spacing:0.2em;color:${EMAIL_BRAND.burgundy};text-align:center;">SEHAM LATINO</p>`

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
    <tr><td style="padding:0 0 8px;text-align:center;">${logoCell}</td></tr>
    <tr><td style="padding:0 0 4px;"><div style="height:1px;background:${EMAIL_BRAND.champagne};opacity:0.85;"></div></td></tr>
    <tr><td style="padding:20px 0 0;text-align:${align};">
      <h1 style="margin:0;font-size:24px;font-weight:400;line-height:1.35;color:${EMAIL_BRAND.deepBurgundy};font-family:Georgia,'Times New Roman',Times,serif;">${safeHeading}</h1>
    </td></tr>
  </table>`
}

export function renderCta(locale: 'ar' | 'en', cta: { label: string; href: string } | undefined): string {
  if (!cta?.href) return ''
  const align = locale === 'ar' ? 'right' : 'left'
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0 4px;">
    <tr><td align="${align}">
      <a href="${escapeHtml(cta.href)}" style="display:inline-block;padding:14px 32px;background:${EMAIL_BRAND.burgundy};color:${EMAIL_BRAND.ctaText};text-decoration:none;font-size:15px;line-height:1.2;letter-spacing:0.03em;border-radius:2px;font-family:Georgia,'Times New Roman',Times,serif;">${escapeHtml(cta.label)}</a>
    </td></tr>
  </table>`
}