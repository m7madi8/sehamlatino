import { EMAIL_BRAND } from '@/email/brand'
import { escapeHtml } from '@/lib/escape-html'

/** Personal / lesson communication — receives replies (Reply-To + site contact). */
export const SEHAM_EMAIL = 'seham@sehamlatino.co'

/** Platform technical support — shown in footers and help flows. */
export const SUPPORT_EMAIL = 'support@sehamlatino.co'

export const DEFAULT_EMAIL_FROM = `Seham Latino <${SEHAM_EMAIL}>`

export function supportEmailFooterHtml(locale: 'ar' | 'en'): string {
  const mail = escapeHtml(SUPPORT_EMAIL)
  const label =
    locale === 'ar' ? 'للدعم الفني والمنصة' : 'Platform & technical support'
  const note =
    locale === 'ar'
      ? ' قد يتطلب تفعيل الصندوق وقتا إضافياً؛ للمراسلة الشخصية ردّوا على هذه الرسالة.'
      : ' Inbox activation may take time; reply to this message for personal correspondence.'
  return `Seham Latino · ${escapeHtml(label)}: <a href="mailto:${mail}" style="color:${EMAIL_BRAND.burgundy};text-decoration:none;">${mail}</a>.${escapeHtml(note)}`
}

export function supportEmailFooterText(locale: 'ar' | 'en'): string {
  const label =
    locale === 'ar' ? 'للدعم الفني والمنصة' : 'Platform & technical support'
  const note =
    locale === 'ar'
      ? 'قد يتطلب تفعيل الصندوق وقتاً؛ للمراسلة الشخصية ردّوا على هذه الرسالة.'
      : 'Inbox activation may take time; reply to this message for personal correspondence.'
  return `Seham Latino — ${label}: ${SUPPORT_EMAIL}. ${note}`
}