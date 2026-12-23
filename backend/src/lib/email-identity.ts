import { EMAIL_BRAND } from '@/email/brand'
import { escapeHtml } from '@/lib/escape-html'

/** Personal / lesson communication — receives replies (Reply-To + site contact). */
export const SEHAM_EMAIL = 'seham@sehamlatino.co'

/** Platform technical support — shown in footers and help flows. */
export const SUPPORT_EMAIL = 'support@sehamlatino.co'

export const DEFAULT_EMAIL_FROM = `Seham Latino <${SEHAM_EMAIL}>`

export function supportEmailFooterHtml(locale: 'ar' | 'en'): string {
  const mail = escapeHtml(SUPPORT_EMAIL)
  const supportLabel = locale === 'ar' ? 'الدعم' : 'Support'
  const replyHint =
    locale === 'ar'
      ? 'يمكنك الرد على هذه الرسالة للتواصل مع سهام.'
      : 'You may reply to this message to reach Seham directly.'
  return `<strong style="color:${EMAIL_BRAND.deepBurgundy};font-weight:600;">SEHAM LATINO</strong><br>
    ${escapeHtml(supportLabel)}: <a href="mailto:${mail}" style="color:${EMAIL_BRAND.burgundy};text-decoration:none;">${mail}</a><br>
    <span style="color:${EMAIL_BRAND.secondary};">${escapeHtml(replyHint)}</span>`
}

export function supportEmailFooterText(locale: 'ar' | 'en'): string {
  const replyHint =
    locale === 'ar'
      ? 'يمكنك الرد على هذه الرسالة للتواصل مع سهام.'
      : 'You may reply to this message to reach Seham directly.'
  const label = locale === 'ar' ? 'الدعم' : 'Support'
  return `SEHAM LATINO\n${label}: ${SUPPORT_EMAIL}\n${replyHint}`
}