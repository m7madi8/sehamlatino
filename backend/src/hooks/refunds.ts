import type { CollectionBeforeChangeHook } from 'payload'

import type { Refund } from '@/payload-types'

const PROVIDER_ONLY_FIELDS = ['providerRefundReference', 'completedAt'] as const

const STAFF_TRANSITIONS: Record<string, Set<string>> = {
  requested: new Set(['approved', 'rejected']),
  approved: new Set(['submitted']),
  submitted: new Set(['failed']),
}

function refundStatus(doc: Refund | undefined): string {
  return doc?.status ?? 'requested'
}

/**
 * Refund lifecycle: staff may approve/reject/mark submitted; provider confirmation is system-only.
 * Order `paymentStatus` is never changed from this hook.
 */
export const protectRefundIntegrity: CollectionBeforeChangeHook = ({
  data,
  originalDoc,
  operation,
  req,
}) => {
  if (!data) return data

  if (operation === 'create') {
    if (req?.context?.refundWorkflow !== true) {
      throw new Error('Refunds can only be created through the refund request workflow.')
    }
    return data
  }

  if (!originalDoc) return data

  if (req?.context?.commerceSystem === true) return data

  for (const key of PROVIDER_ONLY_FIELDS) {
    if (
      key in data &&
      (data as Record<string, unknown>)[key] !== (originalDoc as Record<string, unknown>)[key]
    ) {
      throw new Error(
        `${key} is set only after documented payment-provider refund confirmation — not manually.`,
      )
    }
  }

  if ('status' in data && data.status !== originalDoc.status) {
    const from = refundStatus(originalDoc)
    const to = String(data.status)

    if (to === 'confirmed') {
      throw new Error(
        'Refund confirmed status requires provider verification through commerce system workflows.',
      )
    }

    if (req?.context?.refundStaffWorkflow === true) {
      const allowed = STAFF_TRANSITIONS[from]
      if (!allowed?.has(to)) {
        throw new Error(`Refund cannot move from ${from} to ${to} via staff review.`)
      }
      return data
    }

    throw new Error('Refund status changes must use Academy OS refund review actions.')
  }

  return data
}