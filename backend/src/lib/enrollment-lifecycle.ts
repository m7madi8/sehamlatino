import type { AccessPolicySnapshot } from '@/lib/access-policy-snapshot'

export const PERSISTED_ENROLLMENT_STATUSES = ['scheduled', 'active', 'revoked'] as const
export type PersistedEnrollmentStatus = (typeof PERSISTED_ENROLLMENT_STATUSES)[number]

export const EFFECTIVE_ENROLLMENT_STATUSES = ['scheduled', 'active', 'expired', 'revoked'] as const
export type EffectiveEnrollmentStatus = (typeof EFFECTIVE_ENROLLMENT_STATUSES)[number]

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
 * Before `startsAt` → scheduled.
 * After `expiresAt` (when set) → expired.
 */
export function getEffectiveEnrollmentStatus(
  enrollment: EnrollmentTimestamps,
  now: Date = new Date(),
): EffectiveEnrollmentStatus {
  if (enrollment.status === 'revoked' || enrollment.revokedAt) return 'revoked'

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