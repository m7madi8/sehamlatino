import type { CollectionBeforeChangeHook, CollectionBeforeDeleteHook } from 'payload'

import { PRIVATE_LESSON_REQUESTS_COLLECTION } from '@/lib/constants'
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'
import type { PrivateLessonRequestStatus } from '@/lib/private-lesson-constants'
import { assertPrivateLessonApprovedPriceMinor } from '@/lib/private-lesson-price'
import { isPrivilegedStaff } from '@/auth/access-helpers'
import {
  canTransitionPrivateLessonRequest,
  PRIVATE_LESSON_PAYMENT_SETTLEMENT_CONTEXT,
  PrivateLessonRequestStateError,
} from '@/services/private-lesson-request-state'
import { assertPrivateLessonRequestDeletable } from '@/services/pending-request-delete'

const APPROVAL_WRITE_CTX = 'privateLessonApprovalWrite'
const AGREEMENT_WRITE_CTX = 'privateLessonAgreementWrite'

type Snap = {
  finalPriceMinor?: number | null
  currency?: string | null
  agreementDetails?: string | null
  approvedAt?: string | null
  approvedBy?: number | unknown | null
}

function mergedSnapshot(data: Record<string, unknown> | undefined, original: Snap | undefined): Snap {
  const patch = (data?.approvalSnapshot ?? {}) as Snap
  return { ...original, ...patch }
}

function snapshotFieldChanged(
  field: keyof Snap,
  data: Record<string, unknown> | undefined,
  original: Snap | undefined,
): boolean {
  if (!data?.approvalSnapshot || typeof data.approvalSnapshot !== 'object') return false
  const patch = data.approvalSnapshot as Snap
  if (!(field in patch)) return false
  const next = mergedSnapshot(data, original)
  const prev = original ?? {}
  return JSON.stringify(next[field] ?? null) !== JSON.stringify(prev[field] ?? null)
}

function offeringSnapshotChanged(data: Record<string, unknown> | undefined, original: unknown): boolean {
  if (!data || !('offeringSnapshot' in data) || data.offeringSnapshot === undefined) return false
  return JSON.stringify(data.offeringSnapshot ?? null) !== JSON.stringify(original ?? null)
}

export const validatePrivateLessonRequestChange: CollectionBeforeChangeHook = async ({
  data,
  originalDoc,
  operation,
  req,
}) => {
  if (operation === 'create') {
    if (!req.context?.privateLessonSystem) {
      throw new PrivateLessonRequestStateError(
        'Private lesson requests must be created via academy API.',
        'forbidden_create',
      )
    }
    return data
  }

  if (!isPrivilegedStaff(req)) {
    throw new PrivateLessonRequestStateError('Staff only.', 'forbidden_update')
  }

  if (offeringSnapshotChanged(data as Record<string, unknown>, originalDoc?.offeringSnapshot)) {
    throw new PrivateLessonRequestStateError(
      'Offering snapshot is immutable after submission.',
      'immutable_offering_snapshot',
    )
  }

  const originalSnap = originalDoc?.approvalSnapshot as Snap | undefined
  const status = (data?.status ?? originalDoc?.status) as PrivateLessonRequestStatus | undefined
  const lockedAfterPayment =
    status === 'payment_pending' || status === 'paid' || status === 'rejected' || status === 'expired' || status === 'cancelled'

  const priceTouched =
    snapshotFieldChanged('finalPriceMinor', data as Record<string, unknown>, originalSnap) ||
    snapshotFieldChanged('currency', data as Record<string, unknown>, originalSnap)
  const agreementTouched = snapshotFieldChanged(
    'agreementDetails',
    data as Record<string, unknown>,
    originalSnap,
  )
  const metaTouched =
    snapshotFieldChanged('approvedAt', data as Record<string, unknown>, originalSnap) ||
    snapshotFieldChanged('approvedBy', data as Record<string, unknown>, originalSnap)

  if (lockedAfterPayment && (priceTouched || agreementTouched || metaTouched)) {
    throw new PrivateLessonRequestStateError(
      'Approval snapshot cannot be changed after payment_pending.',
      'approval_locked',
    )
  }

  if (priceTouched || metaTouched) {
    if (!req.context?.[APPROVAL_WRITE_CTX]) {
      throw new PrivateLessonRequestStateError(
        'Approval pricing must be set via academy private-lesson services.',
        'approval_snapshot_forbidden',
      )
    }
  }

  if (agreementTouched && !req.context?.[APPROVAL_WRITE_CTX] && !req.context?.[AGREEMENT_WRITE_CTX]) {
    throw new PrivateLessonRequestStateError(
      'Agreement details must be updated via academy private-lesson services.',
      'agreement_snapshot_forbidden',
    )
  }

  const nextStatus = data?.status as PrivateLessonRequestStatus | undefined
  const prevStatus = originalDoc?.status as PrivateLessonRequestStatus | undefined

  if (nextStatus === 'paid') {
    if (!req.context?.[PRIVATE_LESSON_PAYMENT_SETTLEMENT_CONTEXT] || prevStatus !== 'payment_pending') {
      throw new PrivateLessonRequestStateError(
        'paid status requires verified payment settlement.',
        'paid_forbidden',
      )
    }
  } else if (nextStatus && prevStatus && nextStatus !== prevStatus) {
    if (!canTransitionPrivateLessonRequest(prevStatus, nextStatus)) {
      throw new PrivateLessonRequestStateError(
        `Invalid status transition ${prevStatus} → ${nextStatus}`,
        'invalid_status_transition',
      )
    }
  }

  if (nextStatus === 'approved' || priceTouched) {
    const snap = mergedSnapshot(data as Record<string, unknown>, originalSnap)
    try {
      assertPrivateLessonApprovedPriceMinor(snap.finalPriceMinor)
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Invalid price.'
      throw new PrivateLessonRequestStateError(msg, 'invalid_price')
    }
    const currency = snap.currency
    if (!currency || !(DISPLAY_CURRENCIES as readonly string[]).includes(currency)) {
      throw new PrivateLessonRequestStateError('Approved requests require a valid currency.', 'invalid_currency')
    }
  }

  return data
}

export const validatePrivateLessonRequestDelete: CollectionBeforeDeleteHook = async ({ id, req }) => {
  if (!req?.payload || id == null) {
    throw new Error('Private lesson request deletion is not allowed.')
  }
  const doc = await req.payload.findByID({
    collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
    id,
    depth: 0,
    overrideAccess: true,
  })
  await assertPrivateLessonRequestDeletable(req.payload, doc)
}