import type { Payload } from 'payload'

import type { CatalogLocale } from '@/lib/catalog-dto'
import type { NotificationType } from '@/lib/gift-constants'
import { enqueueNotification } from '@/services/transactional-email'

const KIND_TO_TYPE: Record<'received' | 'payment_link' | 'rejected', NotificationType> = {
  received: 'registration_request_received',
  payment_link: 'registration_payment_link',
  rejected: 'registration_rejected',
}

export async function enqueueRegistrationNotification(
  payload: Payload,
  input: {
    kind: keyof typeof KIND_TO_TYPE
    requestId: number
    requestReference: string
    recipient: string
    locale: CatalogLocale
    templatePayload: Record<string, unknown>
    eventSuffix?: string
  },
): Promise<void> {
  const notificationType = KIND_TO_TYPE[input.kind]
  const suffix = input.eventSuffix?.trim()
  const eventReference = suffix
    ? `${notificationType}:${input.requestReference}:${input.kind}:${suffix}`
    : `${notificationType}:${input.requestReference}:${input.kind}`
  await enqueueNotification(payload, {
    eventReference,
    notificationType,
    recipient: input.recipient,
    locale: input.locale,
    payloadSummary: {
      requestId: input.requestId,
      requestReference: input.requestReference,
      ...input.templatePayload,
    },
  })
}

export async function safeEnqueueRegistrationNotification(
  payload: Payload,
  input: Parameters<typeof enqueueRegistrationNotification>[1],
): Promise<void> {
  try {
    await enqueueRegistrationNotification(payload, input)
  } catch (err) {
    payload.logger.error({
      msg: 'registration_notification_enqueue_failed',
      kind: input.kind,
      requestReference: input.requestReference,
      error: err instanceof Error ? err.message : 'unknown',
    })
  }
}