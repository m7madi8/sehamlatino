import type { Payload } from 'payload'

import { NOTIFICATION_OUTBOX_COLLECTION } from '@/lib/constants'
import { getEnv } from '@/lib/env'
import type { NotificationType } from '@/lib/gift-constants'
import { escapeHtml } from '@/lib/escape-html'
import { giftDeliveryTemplate } from '@/email/templates/gift-delivery'
import { giftRedemptionTemplate } from '@/email/templates/gift-redemption'
import { markNotificationFailed } from '@/lib/notification-outbox-state'
import { sendViaResend } from '@/services/email-providers/resend'

export type NotificationEnqueueInput = {
  eventReference: string
  notificationType: NotificationType
  recipient: string
  locale: 'ar' | 'en'
  payloadSummary?: Record<string, unknown>
}

export type EmailSendResult =
  | { status: 'sent'; providerReference: string | null }
  | { status: 'not_configured' }
  | { status: 'failed'; reason: string }

export function emailProviderConfigured(): boolean {
  const env = getEnv()
  if (!env.EMAIL_FROM) return false
  if (env.EMAIL_PROVIDER === 'resend') {
    return Boolean(env.EMAIL_API_KEY)
  }
  if (env.EMAIL_PROVIDER === 'console' || env.EMAIL_PROVIDER === 'stub') {
    return env.APP_ENV === 'development' || env.APP_ENV === 'test'
  }
  return false
}

export async function enqueueNotification(
  payload: Payload,
  input: NotificationEnqueueInput,
): Promise<void> {
  const existing = await payload.find({
    collection: NOTIFICATION_OUTBOX_COLLECTION,
    where: { eventReference: { equals: input.eventReference } },
    limit: 1,
    overrideAccess: true,
  })
  if (existing.docs[0]) return

  await payload.create({
    collection: NOTIFICATION_OUTBOX_COLLECTION,
    data: {
      eventReference: input.eventReference,
      notificationType: input.notificationType,
      recipient: input.recipient.toLowerCase(),
      locale: input.locale,
      status: emailProviderConfigured() ? 'queued' : 'not_configured',
      attemptCount: 0,
      payloadSummary: input.payloadSummary ?? {},
    },
    overrideAccess: true,
  })
}

export async function dispatchQueuedEmail(
  payload: Payload,
  rowId: number,
): Promise<EmailSendResult> {
  const row = await payload.findByID({
    collection: NOTIFICATION_OUTBOX_COLLECTION,
    id: rowId,
    overrideAccess: true,
  })

  if (!emailProviderConfigured()) {
    await payload.update({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      id: rowId,
      data: { status: 'not_configured' },
      overrideAccess: true,
    })
    return { status: 'not_configured' }
  }

  const locale = row.locale === 'en' ? 'en' : 'ar'
  let rendered: { subject: string; html: string; text: string }

  if (row.notificationType === 'gift_delivery') {
    rendered = giftDeliveryTemplate(locale, row.payloadSummary as { recipientName?: string })
  } else if (row.notificationType === 'gift_redemption_confirmation') {
    rendered = giftRedemptionTemplate(locale, row.payloadSummary as { courseTitle?: string })
  } else {
    rendered = {
      subject: locale === 'ar' ? 'إشعار من أكاديمية سهام' : 'Seham Academy notification',
      html: `<p>${escapeHtml('Notification pending template.')}</p>`,
      text: 'Notification pending template.',
    }
  }

  const env = getEnv()
  const attemptCount = (row.attemptCount ?? 0) + 1

  if (env.EMAIL_PROVIDER === 'console' || env.EMAIL_PROVIDER === 'stub') {
    payload.logger.info({
      msg: 'email_console_accepted',
      to: row.recipient,
      from: env.EMAIL_FROM,
      subject: rendered.subject,
      notificationType: row.notificationType,
    })

    await payload.update({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      id: rowId,
      data: {
        status: 'sent',
        sentAt: new Date().toISOString(),
        providerReference: 'console-accepted',
        attemptCount,
        failureReason: null,
      },
      overrideAccess: true,
    })

    return { status: 'sent', providerReference: 'console-accepted' }
  }

  if (env.EMAIL_PROVIDER === 'resend' && env.EMAIL_API_KEY && env.EMAIL_FROM) {
    const result = await sendViaResend({
      apiKey: env.EMAIL_API_KEY,
      from: env.EMAIL_FROM,
      to: row.recipient,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    })

    if (result.acceptance === 'accepted') {
      await payload.update({
        collection: NOTIFICATION_OUTBOX_COLLECTION,
        id: rowId,
        data: {
          status: 'sent',
          sentAt: new Date().toISOString(),
          providerReference: result.id,
          attemptCount,
          failureReason: null,
        },
        overrideAccess: true,
      })
      return { status: 'sent', providerReference: result.id }
    }

    const reason = result.reason
    await markNotificationFailed(payload, rowId, reason, row.attemptCount ?? 0)
    return { status: 'failed', reason }
  }

  await payload.update({
    collection: NOTIFICATION_OUTBOX_COLLECTION,
    id: rowId,
    data: { status: 'not_configured' },
    overrideAccess: true,
  })
  return { status: 'not_configured' }
}