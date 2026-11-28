import type { Payload } from 'payload'

import { getEnv } from '@/lib/env'
import { NOTIFICATION_OUTBOX_COLLECTION } from '@/lib/constants'
import type { NotificationType } from '@/lib/gift-constants'
import { escapeHtml } from '@/lib/escape-html'
import { giftDeliveryTemplate } from '@/email/templates/gift-delivery'
import { giftRedemptionTemplate } from '@/email/templates/gift-redemption'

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
  return Boolean(env.EMAIL_PROVIDER && env.EMAIL_FROM)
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
  payload.logger.info({
    msg: 'email_stub_accepted',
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
      providerReference: 'console-stub',
      attemptCount: (row.attemptCount ?? 0) + 1,
    },
    overrideAccess: true,
  })

  return { status: 'sent', providerReference: 'console-stub' }
}