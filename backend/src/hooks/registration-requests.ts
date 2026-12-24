import type { CollectionBeforeChangeHook } from 'payload'

import type { RegistrationRequestStatus } from '@/lib/registration-constants'

/** Staff cannot set paid/completed without commerce settlement context. */
export const REGISTRATION_PAYMENT_SETTLEMENT_CONTEXT = 'registrationPaymentSettlement' as const

export const validateRegistrationRequestChange: CollectionBeforeChangeHook = async ({
  data,
  originalDoc,
  operation,
  req,
  context,
}) => {
  if (operation !== 'update' || !originalDoc) return data

  const from = originalDoc.status as RegistrationRequestStatus
  const to = (data?.status ?? from) as RegistrationRequestStatus

  if ((from === 'payment_pending' || from === 'paid' || from === 'completed') && to !== from) {
    if (!context?.[REGISTRATION_PAYMENT_SETTLEMENT_CONTEXT] && (to === 'paid' || to === 'completed')) {
      throw new Error('Registration paid/completed status is set only by payment settlement.')
    }
  }

  if (from === 'paid' || from === 'completed') {
    const approval = data?.approvalSnapshot ?? originalDoc.approvalSnapshot
    const origApproval = originalDoc.approvalSnapshot
    if (JSON.stringify(approval) !== JSON.stringify(origApproval) && !req.user) {
      throw new Error('Approval snapshot is locked after payment.')
    }
  }

  return data
}