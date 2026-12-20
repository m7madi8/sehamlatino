'use server'

import { withStaffPayload } from '@/academy-os/actions/staff'
import { safeRevalidate } from '@/academy-os/lib/revalidate'
import { GIFT_PRODUCTS_COLLECTION, GIFT_VOUCHERS_COLLECTION } from '@/lib/constants'
import { recordSecurityAudit } from '@/services/audit-log'
import type { GiftCoordinationStatus } from '@/lib/gift-constants'

const REVOKABLE_STATUSES = new Set(['issued', 'awaiting_scheduling'])
const MANUAL_MODES = new Set(['manual_private', 'manual_studio'])

export async function saveGiftProductBasics(
  productId: number,
  data: {
    status: 'draft' | 'published' | 'archived'
    sortOrder: number
    availabilityCommercialReady: boolean
    availabilityPublicListing: boolean
    titleAr: string
    titleEn: string
    descriptionAr?: string
    descriptionEn?: string
  },
) {
  return withStaffPayload(async ({ payload, user }) => {
    const current = await payload.findByID({
      collection: GIFT_PRODUCTS_COLLECTION,
      id: productId,
      depth: 0,
      user,
      overrideAccess: false,
    })
    const pricing = (current.pricing || []).map((row) => ({
      currency: row.currency,
      amountMinor: row.amountMinor,
      purchasable: data.availabilityCommercialReady,
    }))
    await payload.update({
      collection: GIFT_PRODUCTS_COLLECTION,
      id: productId,
      data: {
        status: data.status,
        sortOrder: data.sortOrder,
        availability: {
          commercialReady: data.availabilityCommercialReady,
          publicListing: data.availabilityPublicListing,
        },
        pricing,
      },
      user,
      overrideAccess: false,
    })
    await payload.update({
      collection: GIFT_PRODUCTS_COLLECTION,
      id: productId,
      locale: 'ar',
      data: {
        title: data.titleAr.trim(),
        description: data.descriptionAr?.trim() || undefined,
      },
      user,
      overrideAccess: false,
    })
    await payload.update({
      collection: GIFT_PRODUCTS_COLLECTION,
      id: productId,
      locale: 'en',
      data: {
        title: data.titleEn.trim(),
        description: data.descriptionEn?.trim() || undefined,
      },
      user,
      overrideAccess: false,
    })
    safeRevalidate('/os/gifts/products')
    safeRevalidate(`/os/gifts/products/${productId}/edit`)
    return { ok: true as const }
  })
}

export async function updateVoucherCoordination(
  voucherId: number,
  input: {
    coordinationStatus: GiftCoordinationStatus
    schedulingNotes?: string
    serviceScheduledAt?: string | null
  },
) {
  return withStaffPayload(async ({ payload, user }) => {
    const voucher = await payload.findByID({
      collection: GIFT_VOUCHERS_COLLECTION,
      id: voucherId,
      depth: 0,
      user,
      overrideAccess: false,
    })
    if (!MANUAL_MODES.has(voucher.fulfillmentMode)) {
      throw new Error('Coordination applies only to manual service gifts.')
    }
    if (voucher.status !== 'awaiting_scheduling' && voucher.status !== 'issued') {
      throw new Error('Voucher is not open for coordination.')
    }

    const prev = voucher.coordinationStatus
    await payload.update({
      collection: GIFT_VOUCHERS_COLLECTION,
      id: voucherId,
      data: {
        coordinationStatus: input.coordinationStatus,
        schedulingNotes: input.schedulingNotes?.slice(0, 2000),
        serviceScheduledAt: input.serviceScheduledAt || undefined,
      },
      user,
      overrideAccess: false,
    })

    if (prev !== input.coordinationStatus && input.coordinationStatus === 'coordinating') {
      await recordSecurityAudit(payload, 'gift_manual_fulfillment_started', {
        actorType: 'admin',
        actorId: user.id,
        subjectType: 'gift_voucher',
        subjectId: voucherId,
        metadata: {
          previousStatus: prev ?? 'pending',
          newStatus: input.coordinationStatus,
        },
      })
    }

    safeRevalidate('/os/gifts')
    safeRevalidate(`/os/gifts/vouchers/${voucherId}`)
    return { ok: true as const }
  })
}

export async function confirmManualGiftFulfillment(voucherId: number, note?: string) {
  return withStaffPayload(async ({ payload, user }) => {
    const voucher = await payload.findByID({
      collection: GIFT_VOUCHERS_COLLECTION,
      id: voucherId,
      depth: 0,
      user,
      overrideAccess: false,
    })
    if (!MANUAL_MODES.has(voucher.fulfillmentMode)) {
      throw new Error('Not a manual service gift.')
    }
    if (voucher.status !== 'awaiting_scheduling') {
      throw new Error('Voucher must be awaiting scheduling before fulfillment.')
    }

    await payload.update({
      collection: GIFT_VOUCHERS_COLLECTION,
      id: voucherId,
      data: {
        status: 'fulfilled',
        fulfilledAt: new Date().toISOString(),
        schedulingNotes: note ? `${voucher.schedulingNotes || ''}\n${note}`.slice(0, 2000) : voucher.schedulingNotes,
      },
      user,
      overrideAccess: false,
    })

    safeRevalidate('/os/gifts')
    safeRevalidate(`/os/gifts/vouchers/${voucherId}`)
    return { ok: true as const }
  })
}

export async function revokeGiftVoucher(voucherId: number, reason: string) {
  const trimmed = reason.trim()
  if (trimmed.length < 3) throw new Error('Revocation reason is required.')

  return withStaffPayload(async ({ payload, user }) => {
    const voucher = await payload.findByID({
      collection: GIFT_VOUCHERS_COLLECTION,
      id: voucherId,
      depth: 0,
      user,
      overrideAccess: false,
    })

    if (!REVOKABLE_STATUSES.has(voucher.status)) {
      throw new Error('This voucher cannot be revoked in its current state.')
    }
    if (voucher.fulfillmentMode === 'digital_course' && voucher.status === 'redeemed') {
      throw new Error('Redeemed digital gifts require a separate access policy.')
    }

    const previous = voucher.status
    await payload.update({
      collection: GIFT_VOUCHERS_COLLECTION,
      id: voucherId,
      data: {
        status: 'revoked',
        revokedAt: new Date().toISOString(),
        revocationReason: trimmed.slice(0, 500),
      },
      user,
      overrideAccess: false,
    })

    await recordSecurityAudit(payload, 'gift_voucher_revoked', {
      actorType: 'admin',
      actorId: user.id,
      subjectType: 'gift_voucher',
      subjectId: voucherId,
      metadata: { previousStatus: previous, newStatus: 'revoked', reason: trimmed.slice(0, 120) },
    })

    safeRevalidate('/os/gifts')
    safeRevalidate(`/os/gifts/vouchers/${voucherId}`)
    return { ok: true as const }
  })
}

export async function retryNotification(payloadId: number) {
  return withStaffPayload(async ({ payload, user }) => {
    const { dispatchQueuedEmail } = await import('@/services/transactional-email')
    await recordSecurityAudit(payload, 'notification_retry_requested', {
      actorType: 'admin',
      actorId: user.id,
      metadata: { notificationOutboxId: payloadId },
    })
    const result = await dispatchQueuedEmail(payload, payloadId)
    safeRevalidate('/os/gifts')
    safeRevalidate('/os/notifications')
    if (result.status === 'skipped' && result.reason === 'already_sent') {
      return { ok: false as const, error: 'already_sent' }
    }
    if (result.status === 'skipped' && result.reason === 'still_processing') {
      return { ok: false as const, error: 'still_processing' }
    }
    return { ok: true as const, delivery: result.status }
  })
}