import { createHash } from 'node:crypto'

import { EMAIL_BRAND } from '@/email/brand'
import { DEFAULT_EMAIL_FROM, SUPPORT_EMAIL } from '@/lib/email-identity'
import { escapeHtml } from '@/lib/escape-html'
import { getEnv } from '@/lib/env'
import { isValidEmail, normalizeEmail } from '@/lib/normalize-email'
import { resendRequestTimeoutMs } from '@/lib/notification-claim-lease'
import { generateSupportRequestReference } from '@/lib/support-reference'
import { sendViaResend } from '@/services/email-providers/resend'
import {
  SUPPORT_REQUEST_CATEGORIES,
  type SupportRequestCategory,
} from '@/lib/support-request-schema'
import { emailProviderConfigured } from '@/services/transactional-email'

export { SUPPORT_REQUEST_CATEGORIES, type SupportRequestCategory }

export class SupportRequestError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status = 400,
  ) {
    super(message)
    this.name = 'SupportRequestError'
  }
}

export type SubmitSupportRequestInput = {
  fullName: string
  email: string
  message: string
  category: string
  whatsappE164: string
  preferredLocale: 'ar' | 'en'
  honeypot?: string
  idempotencyKey?: string
}

function parseCategory(raw: string): SupportRequestCategory {
  const category = raw.trim().toLowerCase()
  if ((SUPPORT_REQUEST_CATEGORIES as readonly string[]).includes(category)) {
    return category as SupportRequestCategory
  }
  throw new SupportRequestError('Invalid support category.', 'validation_error')
}

function categoryLabel(category: SupportRequestCategory, locale: 'ar' | 'en'): string {
  const labels: Record<SupportRequestCategory, { ar: string; en: string }> = {
    account: { ar: 'الحساب', en: 'Account' },
    payment: { ar: 'الدفع والفواتير', en: 'Payment & billing' },
    library: { ar: 'مكتبتي والوصول للدروس', en: 'My library & access' },
    other: { ar: 'أخرى', en: 'Other' },
  }
  return labels[category][locale]
}

function renderSupportStaffEmail(input: {
  reference: string
  fullName: string
  email: string
  whatsappE164: string
  message: string
  category: SupportRequestCategory
  locale: 'ar' | 'en'
}): { subject: string; html: string; text: string } {
  const categoryText = categoryLabel(input.category, input.locale)
  const subject =
    input.locale === 'en'
      ? `[Seham Latino] Technical support — ${categoryText} — ${input.fullName}`
      : `[سهام لاتينو] دعم تقني — ${categoryText} — ${input.fullName}`

  const rows = [
    { label: input.locale === 'en' ? 'Reference' : 'المرجع', value: input.reference },
    { label: input.locale === 'en' ? 'Category' : 'التصنيف', value: categoryText },
    { label: input.locale === 'en' ? 'Name' : 'الاسم', value: input.fullName },
    { label: input.locale === 'en' ? 'Email' : 'البريد', value: input.email },
    { label: 'WhatsApp', value: input.whatsappE164 },
    { label: input.locale === 'en' ? 'Message' : 'الرسالة', value: input.message },
    { label: input.locale === 'en' ? 'Locale' : 'اللغة', value: input.locale },
  ]

  const htmlRows = rows
    .map(
      (row) =>
        `<tr><td style="padding:8px 12px 8px 0;color:${EMAIL_BRAND.secondary};font-weight:600;vertical-align:top;white-space:nowrap;">${escapeHtml(row.label)}</td>` +
        `<td style="padding:8px 0;color:${EMAIL_BRAND.ink};vertical-align:top;">${escapeHtml(row.value).replace(/\n/g, '<br>')}</td></tr>`,
    )
    .join('')

  const html = `<div style="font-family:Georgia,'Times New Roman',serif;font-size:16px;line-height:1.55;color:${EMAIL_BRAND.ink};">
    <p style="margin:0 0 16px;">${
      input.locale === 'en'
        ? 'A new technical support request was submitted from the contact form.'
        : 'طلب دعم تقني جديد من استمارة التواصل.'
    }</p>
    <table style="border-collapse:collapse;">${htmlRows}</table>
    <p style="margin:16px 0 0;color:${EMAIL_BRAND.secondary};font-size:14px;">${
      input.locale === 'en'
        ? 'Reply to this email to respond directly to the customer.'
        : 'يمكنك الرد على هذه الرسالة للتواصل مع العميلة مباشرة.'
    }</p>
  </div>`

  const text = rows.map((row) => `${row.label}: ${row.value}`).join('\n')

  return { subject, html, text }
}

export async function submitSupportRequest(
  input: SubmitSupportRequestInput,
): Promise<{ requestReference: string; providerReference: string | null }> {
  if (input.honeypot?.trim()) {
    throw new SupportRequestError('Invalid submission.', 'spam_rejected', 400)
  }

  if (!emailProviderConfigured()) {
    throw new SupportRequestError(
      'Support email is not configured.',
      'email_not_configured',
      503,
    )
  }

  const fullName = input.fullName.trim()
  const email = normalizeEmail(input.email)
  const message = input.message.trim()
  const category = parseCategory(input.category)
  const locale = input.preferredLocale === 'en' ? 'en' : 'ar'

  if (!fullName || fullName.length < 2 || fullName.length > 120) {
    throw new SupportRequestError('Invalid name.', 'validation_error')
  }
  if (!isValidEmail(email)) {
    throw new SupportRequestError('Invalid email.', 'validation_error')
  }
  if (message.length < 10 || message.length > 8000) {
    throw new SupportRequestError('Invalid message.', 'validation_error')
  }

  const requestReference = generateSupportRequestReference()
  const rendered = renderSupportStaffEmail({
    reference: requestReference,
    fullName,
    email,
    whatsappE164: input.whatsappE164,
    message,
    category,
    locale,
  })

  const env = getEnv()
  const from = env.EMAIL_FROM || DEFAULT_EMAIL_FROM
  const idemSource = input.idempotencyKey?.trim() || `${email}:${message.slice(0, 200)}:${category}`
  const idempotencyKey = `seham-support-${createHash('sha256').update(idemSource).digest('hex').slice(0, 32)}`

  if (env.EMAIL_PROVIDER === 'console' || env.EMAIL_PROVIDER === 'stub') {
    // eslint-disable-next-line no-console
    console.info({
      msg: 'support_request_console_accepted',
      to: SUPPORT_EMAIL,
      replyTo: email,
      requestReference,
      category,
      locale,
    })
    return { requestReference, providerReference: 'console-accepted' }
  }

  const result = await sendViaResend({
    apiKey: env.EMAIL_API_KEY!,
    from,
    replyTo: email,
    to: SUPPORT_EMAIL,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    idempotencyKey,
    timeoutMs: resendRequestTimeoutMs(),
  })

  if (result.acceptance !== 'accepted') {
    throw new SupportRequestError(
      locale === 'en'
        ? 'We could not send your support request. Please try again shortly.'
        : 'تعذّر إرسال طلب الدعم. حاولي مرة أخرى بعد قليل.',
      result.acceptance === 'rejected' ? 'email_rejected' : 'email_delivery_failed',
      result.acceptance === 'rejected' ? 422 : 503,
    )
  }

  // eslint-disable-next-line no-console
  console.info({
    msg: 'support_request_accepted',
    to: SUPPORT_EMAIL,
    replyTo: email,
    requestReference,
    providerReference: result.id,
    category,
    locale,
  })

  return { requestReference, providerReference: result.id }
}