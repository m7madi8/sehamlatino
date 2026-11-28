import type { Payload } from 'payload'

import { CommerceError } from '@/services/commerce-errors'

/**
 * Phase 08 — verified payment → enrollment (purchase source).
 * Phase 07 defines the contract only; no production fulfillment.
 */
export async function fulfillPaidOrder(
  _payload: Payload,
  _orderReference: string,
): Promise<{ enrollmentId: number }> {
  throw new CommerceError(
    'Order fulfillment requires verified payment (Phase 08).',
    'fulfillment_unavailable',
    503,
  )
}