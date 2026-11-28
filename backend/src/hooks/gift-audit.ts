import type { CollectionAfterChangeHook } from 'payload'

import { recordSecurityAudit } from '@/services/audit-log'
import type { GiftProduct, GiftVoucher } from '@/payload-types'

export const auditGiftProductChange: CollectionAfterChangeHook<GiftProduct> = async ({
  doc,
  operation,
  req,
}) => {
  await recordSecurityAudit(req.payload, operation === 'create' ? 'gift_product_created' : 'gift_product_updated', {
    actorType: 'admin',
    actorId: req.user?.id,
    subjectType: 'gift_product',
    subjectId: doc.id,
    metadata: {
      slug: doc.slug,
      status: doc.status,
      operation,
    },
  })
}

export const auditGiftVoucherStaffChange: CollectionAfterChangeHook<GiftVoucher> = async ({
  doc,
  previousDoc,
  operation,
  req,
}) => {
  if (operation === 'create' && doc.status === 'issued' && !previousDoc) {
    await recordSecurityAudit(req.payload, 'gift_voucher_issued', {
      actorType: req.user ? 'admin' : 'system',
      actorId: req.user?.id,
      subjectType: 'gift_voucher',
      subjectId: doc.id,
      metadata: { status: doc.status },
    })
    return
  }

  if (previousDoc?.status !== doc.status && doc.status === 'revoked') {
    await recordSecurityAudit(req.payload, 'gift_voucher_revoked', {
      actorType: 'admin',
      actorId: req.user?.id,
      subjectType: 'gift_voucher',
      subjectId: doc.id,
      metadata: {
        previousStatus: previousDoc?.status,
        newStatus: doc.status,
        reason: doc.revocationReason ?? null,
      },
    })
  }

  if (
    previousDoc?.status === 'awaiting_scheduling' &&
    doc.status === 'fulfilled' &&
    doc.fulfillmentMode !== 'digital_course'
  ) {
    await recordSecurityAudit(req.payload, 'gift_manual_fulfillment_completed', {
      actorType: 'admin',
      actorId: req.user?.id,
      subjectType: 'gift_voucher',
      subjectId: doc.id,
      metadata: {
        coordinationStatus: doc.coordinationStatus ?? null,
      },
    })
  }
}