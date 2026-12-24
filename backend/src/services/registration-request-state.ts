import type { RegistrationRequestStatus } from '@/lib/registration-constants'

const ALLOWED: Record<RegistrationRequestStatus, Set<RegistrationRequestStatus>> = {
  new: new Set(['under_review', 'rejected']),
  under_review: new Set(['accepted', 'rejected']),
  accepted: new Set(['payment_pending', 'rejected']),
  payment_pending: new Set(['paid']),
  paid: new Set(['completed']),
  completed: new Set(),
  rejected: new Set(),
}

export function canTransitionRegistrationRequest(
  from: RegistrationRequestStatus,
  to: RegistrationRequestStatus,
): boolean {
  if (from === to) return true
  return ALLOWED[from]?.has(to) ?? false
}

export class RegistrationRequestStateError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message)
  }
}