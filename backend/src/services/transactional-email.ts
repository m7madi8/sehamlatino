import { createHash } from 'node:crypto'
import type { Payload } from 'payload'

import { renderNotificationEmail } from '@/email/templates/registry'
import { NOTIFICATION_OUTBOX_COLLECTION } from '@/lib/constants'
import { resolveResendApiKey } from '@/lib/email-credentials'
import { getEnv } from '@/lib/env'
import type { NotificationType } from '@/lib/gift-constants'
import { isValidEmail, normalizeEmail } from '@/lib/normalize-email'
import { isPgUniqueViolation } from '@/lib/private-lesson-idempotency'
import { resendRequestTimeoutMs, withClaimLeaseRenewal } from '@/lib/notification-claim-lease'
import {
  isNotificationClaimToken,
  patchOutboxIfClaimHeld,
  patchOutboxWithoutActiveClaim,
} from '@/lib/notification-outbox-claim'
import { markNotificationFailed, markNotificationFailedForClaim } from '@/lib/notification-outbox-state'
import { sendViaResend, sanitizeProviderReason } from '@/services/email-providers/resend'
import { renderHtmlToPdfBuffer } from '@/services/commerce-invoice-pdf'
import { renderCommerceInvoiceHtmlFromOrder } from '@/services/commerce-invoice-render'
import { ORDERS_COLLECTION, COMMERCE_INVOICES_COLLECTION } from '@/lib/constants'
import { getVerifiedCommercePaymentReference } from '@/services/commerce-payment-reference'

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
  | { status: 'skipped'; reason: string }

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
  const recipient = normalizeEmail(input.recipient)
  if (!isValidEmail(recipient)) {
    payload.logger.warn({
      msg: 'notification_enqueue_invalid_recipient',
      eventReference: input.eventReference,
      notificationType: input.notificationType,
    })
    return
  }

  const existing = await payload.find({
    collection: NOTIFICATION_OUTBOX_COLLECTION,
    where: { eventReference: { equals: input.eventReference } },
    limit: 1,
    overrideAccess: true,
  })
  if (existing.docs[0]) return

  const status = emailProviderConfigured() ? 'queued' : 'not_configured'
  try {
    await payload.create({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      data: {
        eventReference: input.eventReference,
        notificationType: input.notificationType,
        recipient,
        locale: input.locale,
        status,
        attemptCount: 0,
        payloadSummary: input.payloadSummary ?? {},
      },
      overrideAccess: true,
    })
    if (status === 'queued') {
      const { scheduleNotificationWorkerKick } = await import('@/lib/notification-worker-kick')
      scheduleNotificationWorkerKick(payload)
    }
  } catch (err) {
    if (isPgUniqueViolation(err, 'event_reference')) return
    const dup =
      err instanceof Error &&
      /event_reference|eventReference/i.test(err.message) &&
      /duplicate|unique|invalid/i.test(err.message)
    if (dup) return
    throw err
  }
}

export type DispatchQueuedEmailOptions = {
  /** Present when called from the notification worker after atomic claim. */
  claimToken?: string
}

async function assertClaimHeld(
  payload: Payload,
  rowId: number,
  claimToken: string,
): Promise<{ ok: true; attemptCount: number } | { ok: false; reason: string }> {
  const fresh = await payload.findByID({
    collection: NOTIFICATION_OUTBOX_COLLECTION,
    id: rowId,
    overrideAccess: true,
  })
  if (fresh.status === 'sent') return { ok: false, reason: 'already_sent' }
  if (fresh.providerReference !== claimToken) return { ok: false, reason: 'claim_lost' }
  return { ok: true, attemptCount: fresh.attemptCount ?? 0 }
}

export async function dispatchQueuedEmail(
  payload: Payload,
  rowId: number,
  options?: DispatchQueuedEmailOptions,
): Promise<EmailSendResult> {
  const claimToken = options?.claimToken
  const row = await payload.findByID({
    collection: NOTIFICATION_OUTBOX_COLLECTION,
    id: rowId,
    overrideAccess: true,
  })

  if (row.status === 'sent') {
    return { status: 'skipped', reason: 'already_sent' }
  }

  if (claimToken) {
    if (row.providerReference !== claimToken) {
      return { status: 'skipped', reason: 'claim_lost' }
    }
    if (row.status !== 'processing') {
      return { status: 'skipped', reason: `status_${row.status}` }
    }
  } else if (row.status === 'processing' || isNotificationClaimToken(row.providerReference)) {
    return { status: 'skipped', reason: 'still_processing' }
  }

  const dispatchableStatuses = new Set(['queued', 'failed', 'not_configured'])
  if (!claimToken && !dispatchableStatuses.has(String(row.status))) {
    return { status: 'skipped', reason: `status_${row.status}` }
  }

  // Retire legacy request-submitted acknowledgments still sitting in the outbox.
  // The approved/payment-required journey now has exactly approval + settlement emails.
  if (row.notificationType === 'registration_request_received') {
    const reason = 'registration_email_suppressed'
    if (claimToken) {
      await markNotificationFailedForClaim(payload, rowId, claimToken, reason, row.attemptCount ?? 0, {
        permanent: true,
      })
    } else {
      await markNotificationFailed(payload, rowId, reason, row.attemptCount ?? 0, { permanent: true })
    }
    return { status: 'skipped', reason }
  }

  if (!isValidEmail(row.recipient)) {
    const reason = 'invalid_recipient'
    if (claimToken) {
      await markNotificationFailedForClaim(payload, rowId, claimToken, reason, row.attemptCount ?? 0, {
        permanent: true,
      })
    } else {
      await markNotificationFailed(payload, rowId, reason, row.attemptCount ?? 0, { permanent: true })
    }
    return { status: 'failed', reason }
  }

  if (!emailProviderConfigured()) {
    if (claimToken) {
      await patchOutboxIfClaimHeld(rowId, claimToken, {
        status: 'not_configured',
        providerReference: null,
      })
    } else {
      await patchOutboxWithoutActiveClaim(rowId, {
        status: 'not_configured',
        providerReference: null,
      })
    }
    return { status: 'not_configured' }
  }

  const env = getEnv()
  const locale = row.locale === 'en' ? 'en' : 'ar'
  const summary = (row.payloadSummary ?? {}) as Record<string, unknown>
  const renderedResult = renderNotificationEmail(row.notificationType as NotificationType, locale, summary, {
    allowedOrigins: [env.FRONTEND_URL, env.SERVER_URL],
  })

  if (!renderedResult.ok) {
    const permanent =
      renderedResult.reason === 'invoice_url_not_ready' ||
      renderedResult.reason === 'template_not_implemented' ||
      renderedResult.reason === 'unknown_notification_type'
    if (claimToken) {
      await markNotificationFailedForClaim(payload, rowId, claimToken, renderedResult.reason, row.attemptCount ?? 0, {
        permanent,
      })
    } else {
      await markNotificationFailed(payload, rowId, renderedResult.reason, row.attemptCount ?? 0, {
        permanent,
      })
    }
    return permanent
      ? { status: 'skipped', reason: renderedResult.reason }
      : { status: 'failed', reason: renderedResult.reason }
  }

  const rendered = renderedResult.email

  let attachments: { filename: string; content: string }[] | undefined
  if (row.notificationType === 'invoice_email' && typeof summary.orderReference === 'string') {
    const orderRef = summary.orderReference.trim()
    const orders = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: orderRef } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    const order = orders.docs[0]
    if (order) {
      const inv = await payload.find({
        collection: COMMERCE_INVOICES_COLLECTION,
        where: { order: { equals: order.id } },
        limit: 1,
        overrideAccess: true,
      })
      const invoice = inv.docs[0]
      if (invoice) {
        const paymentReference = await getVerifiedCommercePaymentReference(payload, Number(order.id))
        const html = renderCommerceInvoiceHtmlFromOrder(order, {
          invoiceNumber: invoice.invoiceNumber,
          customerName: invoice.customerName ?? undefined,
          customerEmail: invoice.customerEmail ?? undefined,
          amountMinor: invoice.amountMinor,
          currency: invoice.currency,
          issuedAt: invoice.issuedAt,
          paymentReference,
        })
        if (html) {
          const pdf = await renderHtmlToPdfBuffer(html)
          if (pdf.ok) {
            attachments = [
              {
                filename: `${invoice.invoiceNumber || 'invoice'}.pdf`,
                content: pdf.buffer.toString('base64'),
              },
            ]
          } else if (claimToken) {
            await markNotificationFailedForClaim(
              payload,
              rowId,
              claimToken,
              `invoice_pdf:${pdf.reason}`,
              row.attemptCount ?? 0,
              { permanent: false },
            )
            return { status: 'failed', reason: pdf.reason }
          } else {
            await markNotificationFailed(payload, rowId, `invoice_pdf:${pdf.reason}`, row.attemptCount ?? 0, {
              permanent: false,
            })
            return { status: 'failed', reason: pdf.reason }
          }
        }
      }
    }
    if (!attachments?.length) {
      const reason = 'invoice_pdf_missing'
      if (claimToken) {
        await markNotificationFailedForClaim(payload, rowId, claimToken, reason, row.attemptCount ?? 0, {
          permanent: false,
        })
      } else {
        await markNotificationFailed(payload, rowId, reason, row.attemptCount ?? 0, { permanent: false })
      }
      return { status: 'failed', reason }
    }
  }

  if (claimToken) {
    const held = await assertClaimHeld(payload, rowId, claimToken)
    if (!held.ok) return { status: 'skipped', reason: held.reason }
  }

  const attemptCount = (row.attemptCount ?? 0) + 1

  if (env.EMAIL_PROVIDER === 'console' || env.EMAIL_PROVIDER === 'stub') {
    payload.logger.info({
      msg: 'email_console_accepted',
      to: row.recipient,
      from: env.EMAIL_FROM,
      subject: rendered.subject,
      notificationType: row.notificationType,
    })

    const sentAt = new Date().toISOString()
    if (claimToken) {
      const ok = await patchOutboxIfClaimHeld(rowId, claimToken, {
        status: 'sent',
        sentAt,
        providerReference: 'console-accepted',
        attemptCount,
        failureReason: null,
        nextAttemptAt: null,
      })
      if (!ok) return { status: 'skipped', reason: 'claim_lost' }
    } else {
      await payload.update({
        collection: NOTIFICATION_OUTBOX_COLLECTION,
        id: rowId,
        data: {
          status: 'sent',
          sentAt,
          providerReference: 'console-accepted',
          attemptCount,
          failureReason: null,
        },
        overrideAccess: true,
      })
    }

    return { status: 'sent', providerReference: 'console-accepted' }
  }

  const apiKey = env.EMAIL_API_KEY
  if (env.EMAIL_PROVIDER === 'resend' && apiKey && env.EMAIL_FROM) {
    const sendOnce = async (abortSignal?: AbortSignal) =>
      sendViaResend({
        apiKey,
        from: env.EMAIL_FROM!,
        replyTo: env.EMAIL_REPLY_TO,
        to: row.recipient,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        attachments,
        idempotencyKey: `seham-outbox-${createHash('sha256').update(row.eventReference).digest('hex')}`,
        timeoutMs: resendRequestTimeoutMs(),
        abortSignal,
      })

    const result = claimToken
      ? await withClaimLeaseRenewal(rowId, claimToken, (abortSignal) => sendOnce(abortSignal))
      : await sendOnce()

    if (result.acceptance === 'accepted') {
      const sentAt = new Date().toISOString()
      if (claimToken) {
        const ok = await patchOutboxIfClaimHeld(rowId, claimToken, {
          status: 'sent',
          sentAt,
          providerReference: result.id,
          attemptCount,
          failureReason: null,
          nextAttemptAt: null,
        })
        if (!ok) return { status: 'skipped', reason: 'claim_lost' }
      } else {
        await payload.update({
          collection: NOTIFICATION_OUTBOX_COLLECTION,
          id: rowId,
          data: {
            status: 'sent',
            sentAt,
            providerReference: result.id,
            attemptCount,
            failureReason: null,
          },
          overrideAccess: true,
        })
      }
      return { status: 'sent', providerReference: result.id }
    }

    const reason = sanitizeProviderReason(result.reason, apiKey)
    const permanent = result.acceptance === 'rejected' && !result.retryable
    if (claimToken) {
      await markNotificationFailedForClaim(payload, rowId, claimToken, reason, row.attemptCount ?? 0, {
        permanent,
      })
    } else {
      await markNotificationFailed(payload, rowId, reason, row.attemptCount ?? 0, { permanent })
    }
    return { status: 'failed', reason }
  }

  if (claimToken) {
    await patchOutboxIfClaimHeld(rowId, claimToken, { status: 'not_configured', providerReference: null })
  } else {
    await patchOutboxWithoutActiveClaim(rowId, { status: 'not_configured', providerReference: null })
  }
  return { status: 'not_configured' }
}
