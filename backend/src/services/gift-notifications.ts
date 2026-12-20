import type { Payload } from 'payload'

import { GIFT_VOUCHERS_COLLECTION, ORDERS_COLLECTION } from '@/lib/constants'
import { decryptGiftPageToken } from '@/lib/gift-code-cipher'
import type { GiftWhatsAppStatus } from '@/lib/gift-constants'
import { getEnv } from '@/lib/env'
import { getPgPool } from '@/lib/pg-pool'
import type { GiftVoucher } from '@/payload-types'
import {
  isWhatsAppGiftConfigured,
  sendGiftWhatsAppTemplate,
  type WhatsAppFetchFn,
} from '@/services/whatsapp-cloud'
import { enqueueNotification } from '@/services/transactional-email'

type NotificationLocale = 'ar' | 'en'

/** Automatic WhatsApp retries stop after this many failed sends. A sent message is never retried. */
export const GIFT_WHATSAPP_MAX_ATTEMPTS = 5

/** Delay before the next attempt. `completedFailures` is how many failures are already recorded. */
export function whatsappRetryDelayMs(completedFailures: number): number {
  const step = Math.min(Math.max(completedFailures, 0), 6)
  return 60_000 * 2 ** step
}

export function whatsappRetryIsDue(input: {
  status: string | null | undefined
  attemptCount: number | null | undefined
  nextAttemptAt: string | null | undefined
  now?: number
}): boolean {
  if (input.status !== 'failed') return false
  if ((input.attemptCount ?? 0) >= GIFT_WHATSAPP_MAX_ATTEMPTS) return false
  if (!input.nextAttemptAt) return false
  const due = Date.parse(input.nextAttemptAt)
  return Number.isFinite(due) && due <= (input.now ?? Date.now())
}

type OrderCustomerSnapshot = {
  email?: string
  firstName?: string
  lastName?: string
  checkoutLocale?: string
}

/** Public landing URL carrying the secret page token. NEVER log the return value. */
export function buildGiftPageUrl(tokenPlain: string, locale: NotificationLocale = 'ar'): string {
  const base = getEnv().FRONTEND_URL.replace(/\/$/, '')
  const query = locale === 'en' ? '?lang=en' : ''
  return `${base}/gift/${encodeURIComponent(tokenPlain)}${query}`
}

function localeOf(snapshot: OrderCustomerSnapshot | undefined): NotificationLocale {
  return snapshot?.checkoutLocale === 'en' ? 'en' : 'ar'
}

function displayName(snapshot: OrderCustomerSnapshot | undefined): string {
  const parts = [snapshot?.firstName, snapshot?.lastName].filter(Boolean)
  return parts.join(' ').trim() || snapshot?.email || ''
}

/**
 * Atomically claim the WhatsApp slot so concurrent fulfillment replays never double-send.
 * Returns true when this caller now owns the send.
 */
async function claimWhatsAppSlot(voucherId: number, allowRetry: boolean): Promise<boolean> {
  const res = await getPgPool().query(
    `UPDATE gift_vouchers
     SET whatsapp_status = 'queued'::enum_gift_vouchers_whatsapp_status,
         whatsapp_error = NULL,
         whatsapp_idempotency_key = COALESCE(whatsapp_idempotency_key, 'gift-wa:' || id::text),
         updated_at = now()
     WHERE id = $1
       AND status = 'issued'::enum_gift_vouchers_status
       AND (
         whatsapp_status IS NULL
         OR whatsapp_status = 'pending'::enum_gift_vouchers_whatsapp_status
         OR ($2::boolean AND whatsapp_status IN (
              'failed'::enum_gift_vouchers_whatsapp_status,
              'not_configured'::enum_gift_vouchers_whatsapp_status
            ))
         OR (whatsapp_status = 'queued'::enum_gift_vouchers_whatsapp_status
             AND updated_at < now() - interval '10 minutes')
       )
     RETURNING id`,
    [voucherId, allowRetry],
  )
  return (res.rowCount ?? 0) > 0
}

async function recordWhatsAppOutcome(
  payload: Payload,
  voucher: GiftVoucher,
  data: {
    whatsappStatus: GiftWhatsAppStatus
    whatsappMessageId?: string | null
    whatsappSentAt?: string | null
    whatsappError?: string | null
  },
): Promise<void> {
  const failed = data.whatsappStatus === 'failed'
  const attempts = failed
    ? Number(voucher.whatsappAttemptCount ?? 0) + 1
    : Number(voucher.whatsappAttemptCount ?? 0)
  const scheduleRetry = failed && attempts < GIFT_WHATSAPP_MAX_ATTEMPTS
  await setWhatsAppStatus(payload, voucher.id, {
    ...data,
    whatsappError: data.whatsappError ? data.whatsappError.slice(0, 300) : data.whatsappError,
    whatsappAttemptCount: attempts,
    whatsappNextAttemptAt: scheduleRetry
      ? new Date(Date.now() + whatsappRetryDelayMs(attempts - 1)).toISOString()
      : null,
  })
}

async function setWhatsAppStatus(
  payload: Payload,
  voucherId: number,
  data: {
    whatsappStatus: GiftWhatsAppStatus
    whatsappMessageId?: string | null
    whatsappSentAt?: string | null
    whatsappError?: string | null
    whatsappAttemptCount?: number
    whatsappNextAttemptAt?: string | null
  },
): Promise<void> {
  await payload.update({
    collection: GIFT_VOUCHERS_COLLECTION,
    id: voucherId,
    data,
    overrideAccess: true,
  })
}

export type DeliverGiftWhatsAppOptions = {
  locale?: NotificationLocale
  /** Staff/ops resend: also retries `failed` and `not_configured`. */
  retry?: boolean
  fetchFn?: WhatsAppFetchFn
}

/**
 * Sends the gift link template to the recipient and records the outcome on the voucher.
 * Never throws for provider problems — delivery state lives on `gift-vouchers.whatsappStatus`.
 */
export async function deliverGiftWhatsApp(
  payload: Payload,
  voucherId: number,
  options: DeliverGiftWhatsAppOptions = {},
): Promise<GiftWhatsAppStatus> {
  const voucher = (await payload.findByID({
    collection: GIFT_VOUCHERS_COLLECTION,
    id: voucherId,
    depth: 0,
    overrideAccess: true,
  })) as GiftVoucher

  if (voucher.status !== 'issued') return (voucher.whatsappStatus ?? 'skipped') as GiftWhatsAppStatus

  if (!voucher.recipientWhatsappE164) {
    if (!voucher.whatsappStatus || voucher.whatsappStatus === 'pending') {
      await setWhatsAppStatus(payload, voucherId, { whatsappStatus: 'skipped' })
    }
    return 'skipped'
  }

  if (!isWhatsAppGiftConfigured()) {
    if (!voucher.whatsappStatus || voucher.whatsappStatus === 'pending') {
      await setWhatsAppStatus(payload, voucherId, { whatsappStatus: 'not_configured' })
    }
    return 'not_configured'
  }

  const claimed = await claimWhatsAppSlot(voucherId, options.retry === true)
  if (!claimed) return (voucher.whatsappStatus ?? 'pending') as GiftWhatsAppStatus

  const token = decryptGiftPageToken(voucher.giftTokenCipher)
  if (!token) {
    await recordWhatsAppOutcome(payload, voucher, {
      whatsappStatus: 'failed',
      whatsappError: 'gift_link_unavailable',
    })
    return 'failed'
  }

  const result = await sendGiftWhatsAppTemplate(
    {
      toE164: voucher.recipientWhatsappE164,
      recipientName: voucher.recipientName || '',
      senderName: voucher.senderName || '',
      giftUrl: buildGiftPageUrl(token, options.locale ?? 'ar'),
      giftMessage: voucher.giftMessage,
    },
    options.fetchFn ? { fetchFn: options.fetchFn } : undefined,
  )

  if (result.status === 'sent') {
    await recordWhatsAppOutcome(payload, voucher, {
      whatsappStatus: 'sent',
      whatsappMessageId: result.messageId,
      whatsappSentAt: new Date().toISOString(),
      whatsappError: null,
    })
    return 'sent'
  }

  if (result.status === 'not_configured') {
    await setWhatsAppStatus(payload, voucherId, { whatsappStatus: 'not_configured' })
    return 'not_configured'
  }

  payload.logger.warn({ msg: 'gift_whatsapp_send_failed', voucherId, retryable: result.retryable })
  await recordWhatsAppOutcome(payload, voucher, {
    whatsappStatus: 'failed',
    whatsappError: result.reason,
  })
  return 'failed'
}

/**
 * Due failed WhatsApp gifts. Invoked from the existing notification worker.
 * Sent rows are excluded, so a delivered message is not sent again.
 */
export async function processDueGiftWhatsAppRetries(
  payload: Payload,
  limit = 10,
): Promise<{ attempted: number; sent: number }> {
  const nowIso = new Date().toISOString()
  const due = await payload.find({
    collection: GIFT_VOUCHERS_COLLECTION,
    where: {
      and: [
        { whatsappStatus: { equals: 'failed' } },
        { whatsappNextAttemptAt: { less_than_equal: nowIso } },
        { whatsappAttemptCount: { less_than: GIFT_WHATSAPP_MAX_ATTEMPTS } },
      ],
    },
    limit,
    depth: 0,
    overrideAccess: true,
  })

  let sent = 0
  for (const doc of due.docs) {
    const row = doc as GiftVoucher
    if (
      !whatsappRetryIsDue({
        status: row.whatsappStatus,
        attemptCount: row.whatsappAttemptCount,
        nextAttemptAt: row.whatsappNextAttemptAt,
      })
    ) {
      continue
    }
    const status = await deliverGiftWhatsApp(payload, row.id, { retry: true })
    if (status === 'sent') sent += 1
  }
  return { attempted: due.docs.length, sent }
}

/**
 * Post-payment notifications for a freshly issued (or replayed) gift order. Idempotent:
 * outbox rows dedupe on `eventReference`, WhatsApp is claim-guarded. Failures are isolated per channel.
 */
export async function afterGiftPaid(
  payload: Payload,
  input: { orderReference: string; voucherId: number },
): Promise<{ whatsappStatus: GiftWhatsAppStatus | 'error'; emailEnqueued: boolean }> {
  const { orderReference, voucherId } = input

  const orders = await payload.find({
    collection: ORDERS_COLLECTION,
    where: { orderReference: { equals: orderReference } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const order = orders.docs[0]
  const snapshot = order?.customerSnapshot as
    | (OrderCustomerSnapshot & {
        gift?: { deliveryChannel?: string; senderPhoneE164?: string }
      })
    | undefined
  const locale = localeOf(snapshot)
  const channel =
    snapshot?.gift?.deliveryChannel === 'email' || snapshot?.gift?.deliveryChannel === 'whatsapp'
      ? snapshot.gift.deliveryChannel
      : null

  let voucher = (await payload.findByID({
    collection: GIFT_VOUCHERS_COLLECTION,
    id: voucherId,
    depth: 0,
    overrideAccess: true,
  })) as GiftVoucher

  if (channel || snapshot?.gift?.senderPhoneE164) {
    const skipWhatsapp =
      channel === 'email' && (!voucher.whatsappStatus || voucher.whatsappStatus === 'pending')
    await payload.update({
      collection: GIFT_VOUCHERS_COLLECTION,
      id: voucherId,
      overrideAccess: true,
      data: {
        ...(channel ? { deliveryChannel: channel } : {}),
        ...(snapshot?.gift?.senderPhoneE164 ? { senderPhoneE164: snapshot.gift.senderPhoneE164 } : {}),
        ...(skipWhatsapp ? { whatsappStatus: 'skipped' as const } : {}),
      },
    })
    if (skipWhatsapp) voucher = { ...voucher, whatsappStatus: 'skipped' }
  }

  const lineTitle = order?.items?.[0]?.titleSnapshot
  const sendWhatsapp = channel !== 'email'
  const sendEmail = channel !== 'whatsapp' && Boolean(voucher.recipientEmail)

  // 1) The chosen channel only. Gifts issued before channel selection may still use both.
  let whatsappStatus: GiftWhatsAppStatus | 'error' = channel === 'email' ? 'skipped' : 'error'
  if (sendWhatsapp) {
    try {
      whatsappStatus = await deliverGiftWhatsApp(payload, voucherId, { locale })
    } catch (err) {
      payload.logger.error({
        msg: 'gift_whatsapp_delivery_error',
        voucherId,
        error: err instanceof Error ? err.message : 'unknown',
      })
    }
  }

  let emailEnqueued = false
  if (sendEmail && voucher.recipientEmail) {
    try {
      const token = decryptGiftPageToken(voucher.giftTokenCipher)
      if (token) {
        await enqueueNotification(payload, {
          eventReference: `gift_delivery:${voucherId}`,
          notificationType: 'gift_delivery',
          recipient: voucher.recipientEmail,
          locale,
          payloadSummary: {
            recipientName: voucher.recipientName ?? undefined,
            senderName: voucher.senderName ?? undefined,
            giftMessage: voucher.giftMessage ?? undefined,
            // Link only — the redemption code is never placed in email or the outbox.
            giftUrl: buildGiftPageUrl(token, locale),
          },
        })
        emailEnqueued = true
      }
    } catch (err) {
      payload.logger.error({
        msg: 'gift_delivery_email_enqueue_failed',
        voucherId,
        error: err instanceof Error ? err.message : 'unknown',
      })
    }
  }

  // 2) Buyer confirmation (no link, no code).
  const buyerEmail = (voucher.senderEmail || snapshot?.email || '').trim().toLowerCase()
  if (buyerEmail) {
    try {
      await enqueueNotification(payload, {
        eventReference: `gift_purchase_confirmation:${orderReference}`,
        notificationType: 'gift_purchase_confirmation',
        recipient: buyerEmail,
        locale,
        payloadSummary: {
          customerName: voucher.senderName || displayName(snapshot) || undefined,
          recipientName: voucher.recipientName ?? undefined,
          giftTitle: lineTitle,
          orderReference,
          giftReference: voucher.giftReference ?? undefined,
          deliveredViaWhatsApp: whatsappStatus === 'sent',
          whatsappSending: whatsappStatus === 'queued',
          whatsappRetrying: whatsappStatus === 'failed',
          deliveredViaEmail: emailEnqueued,
        },
      })
    } catch (err) {
      payload.logger.error({
        msg: 'gift_purchase_confirmation_enqueue_failed',
        orderReference,
        error: err instanceof Error ? err.message : 'unknown',
      })
    }
  }

  return { whatsappStatus, emailEnqueued }
}

/** Confirmation to the redeeming student — shared by manual-code and redeem-session flows. */
export async function enqueueGiftRedemptionConfirmation(
  payload: Payload,
  input: {
    voucherId: number
    studentId: number
    studentEmail: string
    courseSlug: string | null
    enrollmentId: number | null
    locale: NotificationLocale
  },
): Promise<void> {
  if (!input.enrollmentId || !input.courseSlug) return
  await enqueueNotification(payload, {
    eventReference: `gift-redeem-${input.voucherId}-${input.studentId}`,
    notificationType: 'gift_redemption_confirmation',
    recipient: input.studentEmail,
    locale: input.locale,
    payloadSummary: { courseTitle: input.courseSlug },
  })
}
