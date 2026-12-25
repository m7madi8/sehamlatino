import { EMAIL_BRAND } from '@/email/brand'
import { escapeHtml } from '@/lib/escape-html'

/** Personal / lesson communication — receives replies (Reply-To + site contact). */
export const SEHAM_EMAIL = 'seham@sehamlatino.co'

/** Platform technical support — shown in footers and help flows. */
export const SUPPORT_EMAIL = 'support@sehamlatino.co'

export const DEFAULT_EMAIL_FROM = `Seham Latino <${SEHAM_EMAIL}>`

export function supportEmailFooterHtml(
  locale: 'ar' | 'en',
  options?: { replyTo?: string | null },
): string {
  const mail = escapeHtml(SUPPORT_EMAIL)
  const supportLabel = locale === 'ar' ? 'الدعم' : 'Support'
  const replyTo = options?.replyTo?.trim().toLowerCase() ?? ''
  const canReply = Boolean(replyTo && !replyTo.includes('noreply'))
  const replyHint = canReply
    ? locale === 'ar'
      ? `يمكنك الرد على هذه الرسالة مباشرة (${escapeHtml(replyTo)}).`
      : `You may reply to this message directly (${escapeHtml(replyTo)}).`
    : locale === 'ar'
      ? `للاستفسارات راسلينا على ${mail}.`
      : `For questions, email us at ${mail}.`
  return `<strong style="color:${EMAIL_BRAND.deepBurgundy};font-weight:600;">SEHAM LATINO</strong><br>
    ${escapeHtml(supportLabel)}: <a href="mailto:${mail}" style="color:${EMAIL_BRAND.burgundy};text-decoration:none;">${mail}</a><br>
    <span style="color:${EMAIL_BRAND.secondary};">${escapeHtml(replyHint)}</span>`
}

export function supportEmailFooterText(
  locale: 'ar' | 'en',
  options?: { replyTo?: string | null },
): string {
  const replyTo = options?.replyTo?.trim().toLowerCase() ?? ''
  const canReply = Boolean(replyTo && !replyTo.includes('noreply'))
  const replyHint = canReply
    ? locale === 'ar'
      ? `يمكنك الرد على هذه الرسالة مباشرة (${replyTo}).`
      : `You may reply to this message directly (${replyTo}).`
    : locale === 'ar'
      ? `للاستفسارات: ${SUPPORT_EMAIL}`
      : `Questions: ${SUPPORT_EMAIL}`
  const label = locale === 'ar' ? 'الدعم' : 'Support'
  return `SEHAM LATINO\n${label}: ${SUPPORT_EMAIL}\n${replyHint}`
}