/**
 * Private lesson request lifecycle.
 *
 * **Consistency (Phase 2C.1):** Payload document writes, security audit rows, and notification
 * outbox entries are not a single database transaction — Payload ORM and outbox use separate
 * connections. Mitigations: `enqueueNotification` dedupes on `eventReference`; approve/reject use
 * advisory locks to avoid duplicate outbox rows; audit write failures are logged but do not roll
 * back the request (ops can reconcile from `private_lesson_requests` + outbox). Received-email
 * gaps are closed with `ensurePrivateLessonReceivedNotification` on create and idempotent replay.
 */
import type { Payload } from 'payload'

import type { DisplayCurrency } from '@/lib/catalog-currency'
import type { CatalogLocale } from '@/lib/catalog-dto'
import { pickLocalized } from '@/lib/catalog-dto'
import { normalizeEmail, isValidEmail } from '@/lib/normalize-email'
import {
  PRIVATE_LESSON_OFFERINGS_COLLECTION,
  PRIVATE_LESSON_REQUESTS_COLLECTION,
  type PrivateLessonRequestStatus,
} from '@/lib/private-lesson-constants'
import {
  fingerprintFromPrivateLessonRequestDoc,
  isPgUniqueViolation,
  privateLessonRequestFingerprint,
} from '@/lib/private-lesson-idempotency'
import { generatePrivateLessonRequestReference } from '@/lib/private-lesson-reference'
import { assertPrivateLessonApprovedPriceMinor } from '@/lib/private-lesson-price'
import { withPgAdvisoryXactLock } from '@/lib/pg-pool'
import { resolveWhatsAppPhone } from '@/lib/whatsapp-phone'
import { STUDENTS_COLLECTION } from '@/lib/constants'
import { recordSecurityAudit } from '@/services/audit-log'
import { ensurePrivateLessonReceivedNotification } from '@/services/private-lesson-notification-recovery'
import { enqueuePrivateLessonNotification } from '@/services/private-lesson-notifications'
import {
  assertPrivateLessonRequestDeletable,
  PendingRequestDeleteError,
} from '@/services/pending-request-delete'
import {
  canTransitionPrivateLessonRequest,
  PrivateLessonRequestStateError,
} from '@/services/private-lesson-request-state'

const CTX_CREATE = { privateLessonSystem: true } as const
const CTX_MANAGED = { privateLessonManagedUpdate: true } as const
const CTX_APPROVAL_WRITE = { privateLessonManagedUpdate: true, privateLessonApprovalWrite: true } as const
const CTX_AGREEMENT_WRITE = { privateLessonManagedUpdate: true, privateLessonAgreementWrite: true } as const

export class PrivateLessonRequestError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status = 400,
  ) {
    super(message)
  }
}

export type SubmitPrivateLessonRequestInput = {
  fullName: string
  email: string
  whatsappCountryCode: string
  whatsappNationalNumber: string
  offeringSlug: string
  customerNotes?: string
  preferredLocale: CatalogLocale
  idempotencyKey?: string
  honeypot?: string
}

type StatusHistoryRow = {
  fromStatus?: string | null
  toStatus: string
  changedAt: string
  actorId?: number | null
  note?: string | null
}

function appendHistory(
  existing: StatusHistoryRow[] | null | undefined,
  row: StatusHistoryRow,
): StatusHistoryRow[] {
  return [...(existing ?? []), row]
}

async function withPrivateLessonRequestLock<T>(requestId: number, fn: () => Promise<T>): Promise<T> {
  return withPgAdvisoryXactLock(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1), $2)', ['private_lesson_request', requestId])
  }, fn)
}

async function withPrivateLessonIdempotencyLock<T>(idempotencyKey: string, fn: () => Promise<T>): Promise<T> {
  return withPgAdvisoryXactLock(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [
      'private_lesson_idem',
      idempotencyKey,
    ])
  }, fn)
}

async function loadPublishedOffering(payload: Payload, slug: string, locale: CatalogLocale) {
  const found = await payload.find({
    collection: PRIVATE_LESSON_OFFERINGS_COLLECTION,
    where: {
      and: [{ slug: { equals: slug } }, { status: { equals: 'published' } }],
    },
    limit: 1,
    locale,
    fallbackLocale: 'ar',
    overrideAccess: true,
  })
  return found.docs[0] ?? null
}

async function findByIdempotencyKey(payload: Payload, idempotencyKey: string) {
  const prior = await payload.find({
    collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
    where: { idempotencyKey: { equals: idempotencyKey } },
    limit: 1,
    overrideAccess: true,
  })
  return prior.docs[0] ?? null
}

function assertIdempotencyFingerprintMatch(
  doc: {
    email: string
    fullName: string
    whatsappE164: string
    offeringSnapshot?: { slug?: string | null } | null
    customerNotes?: string | null
  },
  fingerprint: string,
): void {
  const stored = fingerprintFromPrivateLessonRequestDoc(doc)
  if (stored !== fingerprint) {
    throw new PrivateLessonRequestError(
      'Idempotency key was already used with different request parameters.',
      'idempotency_conflict',
      409,
    )
  }
}

async function staffActor(payload: Payload, actorUserId: number) {
  return payload.findByID({ collection: 'users', id: actorUserId, overrideAccess: true })
}

async function getRequestOrThrow(payload: Payload, requestId: number) {
  const doc = await payload.findByID({
    collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
    id: requestId,
    depth: 0,
    overrideAccess: true,
  })
  if (!doc) throw new PrivateLessonRequestStateError('Request not found.', 'not_found')
  return doc
}

export async function submitPrivateLessonRequest(
  payload: Payload,
  input: SubmitPrivateLessonRequestInput,
): Promise<{ requestReference: string; status: 'new' }> {
  if (input.honeypot?.trim()) {
    throw new PrivateLessonRequestError('Invalid submission.', 'spam_rejected', 400)
  }

  const fullName = input.fullName.trim()
  const email = normalizeEmail(input.email)
  if (!fullName || fullName.length < 2 || !isValidEmail(email)) {
    throw new PrivateLessonRequestError('Invalid contact details.', 'validation_error')
  }

  const localeEarly = input.preferredLocale === 'en' ? 'en' : 'ar'
  const phone = resolveWhatsAppPhone(input.whatsappCountryCode, input.whatsappNationalNumber)
  if (!phone.ok) {
    throw new PrivateLessonRequestError(
      phone.code === 'required'
        ? localeEarly === 'en'
          ? 'Phone number is required.'
          : 'رقم الهاتف مطلوب.'
        : localeEarly === 'en'
          ? 'Invalid WhatsApp number.'
          : 'رقم واتساب غير صالح.',
      'validation_error',
    )
  }

  const offeringSlug = input.offeringSlug.trim()
  const offering = await loadPublishedOffering(payload, offeringSlug, input.preferredLocale)
  if (!offering) {
    throw new PrivateLessonRequestError('Offering not available.', 'offering_not_found', 404)
  }

  const fingerprint = privateLessonRequestFingerprint({
    email,
    fullName,
    whatsappE164: phone.e164,
    offeringSlug,
    customerNotes: input.customerNotes,
  })

  const idemKey = input.idempotencyKey?.trim() || ''

  const persistNew = async (): Promise<{ requestReference: string; status: 'new' }> => {
    let linkedStudentId: number | undefined
    const studentMatch = await payload.find({
      collection: STUDENTS_COLLECTION,
      where: { email: { equals: email } },
      limit: 1,
      overrideAccess: true,
    })
    if (studentMatch.docs[0]) linkedStudentId = studentMatch.docs[0].id

    const now = new Date()
    const title =
      pickLocalized(offering as unknown as Record<string, unknown>, input.preferredLocale, 'title') ??
      (typeof offering.title === 'string' ? offering.title : offering.slug)
    const ref = generatePrivateLessonRequestReference(now)

    let doc
    try {
      doc = await payload.create({
        collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
        data: {
          requestReference: ref,
          status: 'new',
          fullName,
          email,
          whatsappCountryCode: phone.code!,
          whatsappNationalNumber: phone.national!,
          whatsappE164: phone.e164!,
          offering: offering.id,
          offeringSnapshot: {
            offeringId: offering.id,
            slug: offering.slug,
            title,
            sessionCount: offering.sessionCount,
            snapshottedAt: now.toISOString(),
          },
          customerNotes: input.customerNotes?.trim()?.slice(0, 4000) || undefined,
          preferredLocale: input.preferredLocale,
          linkedStudent: linkedStudentId,
          idempotencyKey: idemKey || undefined,
          statusHistory: [
            {
              fromStatus: null,
              toStatus: 'new',
              changedAt: now.toISOString(),
              actorId: null,
              note: 'submitted',
            },
          ],
        },
        overrideAccess: true,
        context: { privateLessonSystem: true },
      })
    } catch (err) {
      if (idemKey && isPgUniqueViolation(err, 'idempotency')) {
        const existing = await findByIdempotencyKey(payload, idemKey)
        if (existing) {
          assertIdempotencyFingerprintMatch(existing, fingerprint)
          await ensurePrivateLessonReceivedNotification(payload, existing)
          return { requestReference: existing.requestReference, status: 'new' }
        }
      }
      throw err
    }

    await recordSecurityAudit(payload, 'private_lesson_request_created', {
      actorType: 'system',
      subjectType: 'private_lesson_request',
      subjectId: doc.id,
      metadata: {
        requestReference: ref,
        offeringSlug: offering.slug,
        preferredLocale: input.preferredLocale,
      },
    })

    try {
      await ensurePrivateLessonReceivedNotification(payload, doc)
    } catch (err) {
      payload.logger.error({
        msg: 'private_lesson_received_notification_failed',
        requestReference: ref,
        error: err instanceof Error ? err.message : 'unknown',
      })
    }

    return { requestReference: ref, status: 'new' }
  }

  if (idemKey) {
    return withPrivateLessonIdempotencyLock(idemKey, async () => {
      const existing = await findByIdempotencyKey(payload, idemKey)
      if (existing) {
        assertIdempotencyFingerprintMatch(existing, fingerprint)
        await ensurePrivateLessonReceivedNotification(payload, existing)
        return { requestReference: existing.requestReference, status: 'new' }
      }
      return persistNew()
    })
  }

  return persistNew()
}

export async function transitionPrivateLessonRequest(
  payload: Payload,
  requestId: number,
  toStatus: PrivateLessonRequestStatus,
  actorUserId: number,
  note?: string,
): Promise<void> {
  if (toStatus === 'paid') {
    throw new PrivateLessonRequestStateError(
      'paid status requires verified payment settlement.',
      'paid_forbidden',
    )
  }

  const doc = await getRequestOrThrow(payload, requestId)
  const from = doc.status as PrivateLessonRequestStatus
  if (from === toStatus) return
  if (!canTransitionPrivateLessonRequest(from, toStatus)) {
    throw new PrivateLessonRequestStateError(
      `Cannot transition ${from} → ${toStatus}`,
      'invalid_status_transition',
    )
  }

  const now = new Date().toISOString()
  const patch: Record<string, unknown> = {
    status: toStatus,
    statusHistory: appendHistory(doc.statusHistory as StatusHistoryRow[], {
      fromStatus: from,
      toStatus,
      changedAt: now,
      actorId: actorUserId,
      note: note?.trim()?.slice(0, 500),
    }),
  }
  if (toStatus === 'under_review' && !doc.reviewStartedAt) patch.reviewStartedAt = now
  if (toStatus === 'contacted' && !doc.contactedAt) patch.contactedAt = now

  const actor = await staffActor(payload, actorUserId)
  await payload.update({
    collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
    id: requestId,
    data: patch,
    overrideAccess: true,
    user: actor,
    context: { ...CTX_MANAGED },
  })

  const auditEvent =
    toStatus === 'under_review'
      ? 'private_lesson_request_review_started'
      : toStatus === 'contacted'
        ? 'private_lesson_request_contacted'
        : 'private_lesson_request_status_changed'

  await recordSecurityAudit(payload, auditEvent, {
    actorType: 'admin',
    actorId: actorUserId,
    subjectType: 'private_lesson_request',
    subjectId: requestId,
    metadata: { from, to: toStatus },
  })
}

export async function updatePrivateLessonInternalNotes(
  payload: Payload,
  requestId: number,
  actorUserId: number,
  internalNotes: string,
): Promise<void> {
  await getRequestOrThrow(payload, requestId)
  const actor = await staffActor(payload, actorUserId)
  await payload.update({
    collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
    id: requestId,
    data: { internalNotes: internalNotes.trim().slice(0, 8000) },
    overrideAccess: true,
    user: actor,
    context: { ...CTX_MANAGED },
  })
  await recordSecurityAudit(payload, 'private_lesson_request_internal_notes_updated', {
    actorType: 'admin',
    actorId: actorUserId,
    subjectType: 'private_lesson_request',
    subjectId: requestId,
  })
}

export async function approvePrivateLessonRequest(
  payload: Payload,
  requestId: number,
  actorUserId: number,
  input: {
    finalPriceMinor: number
    currency: DisplayCurrency
    agreementDetails?: string
  },
): Promise<void> {
  const finalPriceMinor = assertPrivateLessonApprovedPriceMinor(input.finalPriceMinor)

  await withPrivateLessonRequestLock(requestId, async () => {
    const doc = await getRequestOrThrow(payload, requestId)
    const from = doc.status as PrivateLessonRequestStatus
    if (from !== 'contacted') {
      throw new PrivateLessonRequestStateError('Approve only after contacted.', 'invalid_status')
    }

    const now = new Date().toISOString()
    const actor = await staffActor(payload, actorUserId)
    await payload.update({
      collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
      id: requestId,
      data: {
        status: 'approved',
        approvalSnapshot: {
          finalPriceMinor,
          currency: input.currency,
          agreementDetails: input.agreementDetails?.trim()?.slice(0, 4000),
          approvedAt: now,
          approvedBy: actorUserId,
        },
        statusHistory: appendHistory(doc.statusHistory as StatusHistoryRow[], {
          fromStatus: from,
          toStatus: 'approved',
          changedAt: now,
          actorId: actorUserId,
          note: 'approved',
        }),
      },
      overrideAccess: true,
      user: actor,
      context: { ...CTX_APPROVAL_WRITE },
    })

    await recordSecurityAudit(payload, 'private_lesson_request_approved', {
      actorType: 'admin',
      actorId: actorUserId,
      subjectType: 'private_lesson_request',
      subjectId: requestId,
      metadata: {
        finalPriceMinor,
        currency: input.currency,
      },
    })

    await enqueuePrivateLessonNotification(payload, {
      kind: 'approved',
      requestId,
      requestReference: doc.requestReference,
      recipient: doc.email,
      locale: (doc.preferredLocale as CatalogLocale) ?? 'ar',
      templatePayload: {
        fullName: doc.fullName,
        offeringTitle: doc.offeringSnapshot?.title,
        sessionCount: doc.offeringSnapshot?.sessionCount,
        finalPriceMinor,
        currency: input.currency,
        agreementDetails: input.agreementDetails,
        requestReference: doc.requestReference,
      },
    })
  })
}

export async function amendPrivateLessonApprovalSnapshot(
  payload: Payload,
  requestId: number,
  actorUserId: number,
  input: {
    finalPriceMinor?: number
    currency?: DisplayCurrency
    agreementDetails?: string
  },
): Promise<void> {
  await withPrivateLessonRequestLock(requestId, async () => {
    const doc = await getRequestOrThrow(payload, requestId)
    const status = doc.status as PrivateLessonRequestStatus
    if (status !== 'approved') {
      throw new PrivateLessonRequestStateError(
        'Amend approval only while status is approved (before payment_pending).',
        'invalid_status',
      )
    }

    const prev = doc.approvalSnapshot
    if (!prev?.finalPriceMinor || !prev.currency) {
      throw new PrivateLessonRequestStateError('No approval snapshot to amend.', 'no_approval_snapshot')
    }

    const nextMinor =
      input.finalPriceMinor != null
        ? assertPrivateLessonApprovedPriceMinor(input.finalPriceMinor)
        : prev.finalPriceMinor
    const nextCurrency = input.currency ?? prev.currency
    const nextAgreement =
      input.agreementDetails !== undefined
        ? input.agreementDetails.trim().slice(0, 4000)
        : prev.agreementDetails

    const actor = await staffActor(payload, actorUserId)
    const now = new Date().toISOString()

    await payload.update({
      collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
      id: requestId,
      data: {
        approvalSnapshot: {
          finalPriceMinor: nextMinor,
          currency: nextCurrency,
          agreementDetails: nextAgreement,
          approvedAt: prev.approvedAt ?? now,
          approvedBy: prev.approvedBy ?? actorUserId,
        },
      },
      overrideAccess: true,
      user: actor,
      context: { ...CTX_APPROVAL_WRITE },
    })

    await recordSecurityAudit(payload, 'private_lesson_request_approval_amended', {
      actorType: 'admin',
      actorId: actorUserId,
      subjectType: 'private_lesson_request',
      subjectId: requestId,
      metadata: {
        previousFinalPriceMinor: prev.finalPriceMinor,
        previousCurrency: prev.currency,
        newFinalPriceMinor: nextMinor,
        newCurrency: nextCurrency,
        amendedAt: now,
      },
    })
  })
}

export async function rejectPrivateLessonRequest(
  payload: Payload,
  requestId: number,
  actorUserId: number,
  input: { customerRejectionReason?: string; internalNotesAppend?: string },
): Promise<void> {
  const doc = await getRequestOrThrow(payload, requestId)
  const from = doc.status as PrivateLessonRequestStatus
  if (!canTransitionPrivateLessonRequest(from, 'rejected')) {
    throw new PrivateLessonRequestStateError(`Cannot reject from ${from}.`, 'invalid_status')
  }

  const now = new Date().toISOString()
  const notes = [doc.internalNotes, input.internalNotesAppend?.trim()].filter(Boolean).join('\n\n')

  const actor = await staffActor(payload, actorUserId)
  await payload.update({
    collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
    id: requestId,
    data: {
      status: 'rejected',
      rejectedAt: now,
      rejectedBy: actorUserId,
      customerRejectionReason: input.customerRejectionReason?.trim()?.slice(0, 2000),
      internalNotes: notes || undefined,
      statusHistory: appendHistory(doc.statusHistory as StatusHistoryRow[], {
        fromStatus: from,
        toStatus: 'rejected',
        changedAt: now,
        actorId: actorUserId,
        note: 'rejected',
      }),
    },
    overrideAccess: true,
    user: actor,
    context: { ...CTX_MANAGED },
  })

  await recordSecurityAudit(payload, 'private_lesson_request_rejected', {
    actorType: 'admin',
    actorId: actorUserId,
    subjectType: 'private_lesson_request',
    subjectId: requestId,
  })

  await enqueuePrivateLessonNotification(payload, {
    kind: 'rejected',
    requestId,
    requestReference: doc.requestReference,
    recipient: doc.email,
    locale: (doc.preferredLocale as CatalogLocale) ?? 'ar',
    templatePayload: {
      fullName: doc.fullName,
      offeringTitle: doc.offeringSnapshot?.title,
      customerRejectionReason: input.customerRejectionReason,
      requestReference: doc.requestReference,
    },
  })
}

export async function updatePrivateLessonAgreementDraft(
  payload: Payload,
  requestId: number,
  actorUserId: number,
  agreementDetails: string,
): Promise<void> {
  const doc = await getRequestOrThrow(payload, requestId)
  if ((doc.status as PrivateLessonRequestStatus) !== 'approved') {
    throw new PrivateLessonRequestStateError(
      'Agreement text can only be edited while approved (before payment_pending).',
      'invalid_status',
    )
  }
  const snap = doc.approvalSnapshot
  if (!snap?.finalPriceMinor || !snap.currency) {
    throw new PrivateLessonRequestStateError('Set price via approve flow first.', 'no_approval_snapshot')
  }
  const actor = await staffActor(payload, actorUserId)
  await payload.update({
    collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
    id: requestId,
    data: {
      approvalSnapshot: {
        ...snap,
        agreementDetails: agreementDetails.trim().slice(0, 4000),
      },
    },
    overrideAccess: true,
    user: actor,
    context: { ...CTX_AGREEMENT_WRITE },
  })
  await recordSecurityAudit(payload, 'private_lesson_request_agreement_updated', {
    actorType: 'admin',
    actorId: actorUserId,
    subjectType: 'private_lesson_request',
    subjectId: requestId,
  })
}

export { PendingRequestDeleteError as PrivateLessonRequestDeleteError }

export async function deletePrivateLessonRequest(
  payload: Payload,
  requestId: number,
  actorUserId: number,
): Promise<void> {
  const doc = await getRequestOrThrow(payload, requestId)
  try {
    await assertPrivateLessonRequestDeletable(payload, doc)
  } catch (e) {
    if (e instanceof PendingRequestDeleteError) {
      throw new PrivateLessonRequestStateError(e.message, e.code)
    }
    throw e
  }

  const actor = await staffActor(payload, actorUserId)
  await payload.delete({
    collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
    id: requestId,
    overrideAccess: true,
    user: actor ?? undefined,
  })

  await recordSecurityAudit(payload, 'private_lesson_request_status_changed', {
    actorType: 'admin',
    actorId: actorUserId,
    subjectType: 'private_lesson_request',
    subjectId: requestId,
    metadata: {
      action: 'deleted',
      requestReference: doc.requestReference,
    },
  })
}