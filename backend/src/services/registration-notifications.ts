import type { Payload } from 'payload'

import type { CatalogLocale } from '@/lib/catalog-dto'
import { NOTIFICATION_OUTBOX_COLLECTION } from '@/lib/constants'
import type { NotificationType } from '@/lib/gift-constants'
import { enqueueNotification } from '@/services/transactional-email'

const KIND_TO_TYPE: Record<'received' | 'payment_link' | 'rejected', NotificationType> = {
  received: 'registration_request_received',
  payment_link: 'registration_payment_link',
  rejected: 'registration_rejected',
}

export type RegistrationNotificationKind = keyof typeof KIND_TO_TYPE

/** Stable idempotency keys — one logical message per registration request. */
export function registrationNotificationEventReference(
  kind: RegistrationNotificationKind,
  requestReference: string,
  scope: 'initial' | 'manual_resend',
  manualToken?: string,
): string {
  const ref = requestReference.trim()
  if (kind === 'received') {
    return `registration_request_received:${ref}:received`
  }
  if (kind === 'rejected') {
    return `registration_rejected:${ref}:rejected`
  }
  if (scope === 'initial') {
    return `registration_payment_link:${ref}:approval`
  }
  const token = manualToken?.trim() || `${Date.now()}`
  return `registration_payment_link:${ref}:resend:${token}`
}

export async function findRegistrationOutboxByEventReference(
  payload: Payload,
  eventReference: string,
) {
  const existing = await payload.find({
    collection: NOTIFICATION_OUTBOX_COLLECTION,
    where: { eventReference: { equals: eventReference } },
    limit: 1,
    overrideAccess: true,
  })
  return existing.docs[0] ?? null
}

async function registrationApprovalEmailAlreadyDelivered(
  payload: Payload,
  requestReference: string,
): Promise<boolean> {
  const initialRef = registrationNotificationEventReference('payment_link', requestReference, 'initial')
  const row = await findRegistrationOutboxByEventReference(payload, initialRef)
  if (row?.status === 'sent') return true
  const legacy = await payload.find({
    collection: NOTIFICATION_OUTBOX_COLLECTION,
    where: {
      and: [
        { notificationType: { equals: 'registration_payment_link' } },
        {
          eventReference: {
            contains: `registration_payment_link:${requestReference}:`,
          },
        },
        { status: { equals: 'sent' } },
      ],
    },
    limit: 1,
    overrideAccess: true,
  })
  return legacy.totalDocs > 0
}

export async function enqueueRegistrationNotification(
  payload: Payload,
  input: {
    kind: RegistrationNotificationKind
    requestId: number
    requestReference: string
    recipient: string
    locale: CatalogLocale
    templatePayload: Record<string, unknown>
    scope?: 'initial' | 'manual_resend'
    manualToken?: string
    /** When true, skip enqueue if an approval email was already sent (initial scope only). */
    skipIfApprovalAlreadySent?: boolean
  },
): Promise<'enqueued' | 'skipped_duplicate' | 'skipped_already_sent'> {
  const notificationType = KIND_TO_TYPE[input.kind]
  const scope = input.scope ?? 'initial'

  if (
    input.kind === 'payment_link' &&
    scope === 'initial' &&
    input.skipIfApprovalAlreadySent !== false
  ) {
    if (await registrationApprovalEmailAlreadyDelivered(payload, input.requestReference)) {
      return 'skipped_already_sent'
    }
  }

  const eventReference = registrationNotificationEventReference(
    input.kind,
    input.requestReference,
    scope,
    input.manualToken,
  )

  const existing = await findRegistrationOutboxByEventReference(payload, eventReference)
  if (existing) {
    if (existing.status === 'sent') return 'skipped_already_sent'
    return 'skipped_duplicate'
  }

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
  return 'enqueued'
}

export async function safeEnqueueRegistrationNotification(
  payload: Payload,
  input: Parameters<typeof enqueueRegistrationNotification>[1],
): Promise<void> {
  try {
    const result = await enqueueRegistrationNotification(payload, input)
    if (result === 'skipped_already_sent' || result === 'skipped_duplicate') {
      payload.logger.info({
        msg: 'registration_notification_enqueue_skipped',
        kind: input.kind,
        requestReference: input.requestReference,
        result,
      })
    }
  } catch (err) {
    payload.logger.error({
      msg: 'registration_notification_enqueue_failed',
      kind: input.kind,
      requestReference: input.requestReference,
      error: err instanceof Error ? err.message : 'unknown',
    })
  }
}

/** Do not resend "received" on API idempotency replay. */
export async function safeEnqueueRegistrationReceivedOnce(
  payload: Payload,
  input: Omit<Parameters<typeof enqueueRegistrationNotification>[1], 'kind' | 'scope'>,
): Promise<void> {
  const eventReference = registrationNotificationEventReference(
    'received',
    input.requestReference,
    'initial',
  )
  const existing = await findRegistrationOutboxByEventReference(payload, eventReference)
  if (existing) return
  await safeEnqueueRegistrationNotification(payload, { ...input, kind: 'received', scope: 'initial' })
}