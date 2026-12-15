import type { AccessPolicySnapshot } from '@/lib/access-policy-snapshot'

export const PERSISTED_ENROLLMENT_STATUSES = ['scheduled', 'active', 'expired', 'revoked'] as const
export type PersistedEnrollmentStatus = (typeof PERSISTED_ENROLLMENT_STATUSES)[number]

export const EFFECTIVE_ENROLLMENT_STATUSES = ['scheduled', 'active', 'expired', 'revoked'] as const
export type EffectiveEnrollmentStatus = (typeof EFFECTIVE_ENROLLMENT_STATUSES)[number]

/** Statuses that occupy the single live entitlement slot per student+course. */
export const LIVE_ENROLLMENT_STATUSES = ['scheduled', 'active'] as const

export type EnrollmentTimestamps = {
  startsAt: string
  expiresAt?: string | null
  revokedAt?: string | null
  status: PersistedEnrollmentStatus
  accessPolicySnapshot?: AccessPolicySnapshot | null
}

/**
 * Effective access is computed on every protected request (no cron required).
 * Stored `status=revoked` or `revokedAt` → revoked.
 * Stored `status=expired` → expired (persisted after natural expiry for unique-slot safety).
 * Before `startsAt` → scheduled.
 * After `expiresAt` (when set) → expired (even if row still says active until compacted).
 */
export function getEffectiveEnrollmentStatus(
  enrollment: EnrollmentTimestamps,
  now: Date = new Date(),
): EffectiveEnrollmentStatus {
  if (enrollment.status === 'revoked' || enrollment.revokedAt) return 'revoked'
  if (enrollment.status === 'expired') return 'expired'

  const startsAt = new Date(enrollment.startsAt)
  if (now.getTime() < startsAt.getTime()) return 'scheduled'

  if (enrollment.expiresAt) {
    const expiresAt = new Date(enrollment.expiresAt)
    if (now.getTime() >= expiresAt.getTime()) return 'expired'
  } else if (enrollment.accessPolicySnapshot?.kind === 'lifetime') {
    return 'active'
  }

  return 'active'
}

export function hasLearningAccess(effective: EffectiveEnrollmentStatus): boolean {
  return effective === 'active'
}