import type { Payload } from 'payload'

import { fulfillCommerceOrderAfterSettlement } from '@/services/commerce-order-fulfillment'
import { CommerceError } from '@/services/commerce-errors'

/**
 * Verified payment → enrollment (purchase source). Phase 2B.
 */
export async function fulfillPaidOrder(
  payload: Payload,
  orderReference: string,
): Promise<{ enrollmentId: number }> {
  const result = await fulfillCommerceOrderAfterSettlement(payload, orderReference)
  if (result.outcome === 'fulfilled' || result.outcome === 'already_fulfilled') {
    if (result.enrollmentId == null) {
      throw new CommerceError('Fulfillment completed without enrollment id.', 'fulfillment_incomplete', 500)
    }
    return { enrollmentId: result.enrollmentId }
  }
  if (result.outcome === 'gift_issued') {
    throw new CommerceError(
      'Gift orders issue a voucher, not an enrollment.',
      'gift_order_no_enrollment',
      409,
    )
  }
  if (result.outcome === 'skipped') {
    throw new CommerceError(
      `Order fulfillment skipped (${result.reason}).`,
      result.reason,
      409,
    )
  }
  throw new CommerceError(result.message, 'fulfillment_failed', 500)
}