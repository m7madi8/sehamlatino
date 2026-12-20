import { computeExpiresAtUTC } from '@/lib/access-policy-snapshot'
import type { AccessPolicySnapshot } from '@/lib/access-policy-snapshot'
import type { AccessDurationPolicy } from '@/lib/catalog-access-duration'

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

/** Persisted `expiresAt`, or derived from snapshotted policy + `startsAt` when missing. */
export function resolveEnrollmentExpiresAt(enrollment: EnrollmentTimestamps): string | null {
  if (enrollment.expiresAt) return enrollment.expiresAt

  const snap = enrollment.accessPolicySnapshot
  if (!snap || snap.kind === 'lifetime') return null

  const policy: AccessDurationPolicy = {
    kind: snap.kind,
    value: snap.value ?? (snap.kind === 'calendar_months' ? 12 : 0),
  }
  const derived = computeExpiresAtUTC(new Date(enrollment.startsAt), policy)
  return derived ? derived.toISOString() : null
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

  const expiresAtIso = resolveEnrollmentExpiresAt(enrollment)
  if (expiresAtIso) {
    const expiresAt = new Date(expiresAtIso)
    if (now.getTime() >= expiresAt.getTime()) return 'expired'
  } else if (enrollment.accessPolicySnapshot?.kind === 'lifetime') {
    return 'active'
  }

  return 'active'
}

export function hasLearningAccess(effective: EffectiveEnrollmentStatus): boolean {
  return effective === 'active'
}