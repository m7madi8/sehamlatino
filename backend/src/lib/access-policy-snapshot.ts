import type { AccessDurationPolicy } from '@/lib/catalog-access-duration'

export type AccessPolicySnapshot = AccessDurationPolicy & {
  snapshottedAt: string
  courseId: number
  courseSlug?: string
}

/** Add calendar months in UTC (Jan 31 + 1 month → Feb 28/29). */
export function addCalendarMonthsUTC(from: Date, months: number): Date {
  const year = from.getUTCFullYear()
  const month = from.getUTCMonth()
  const day = from.getUTCDate()
  const hour = from.getUTCHours()
  const minute = from.getUTCMinutes()
  const second = from.getUTCSeconds()
  const ms = from.getUTCMilliseconds()

  const targetMonthIndex = month + months
  const anchor = new Date(Date.UTC(year, targetMonthIndex, 1))
  const lastDay = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 0)).getUTCDate()
  const clampedDay = Math.min(day, lastDay)

  return new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), clampedDay, hour, minute, second, ms))
}

export function computeExpiresAtUTC(startsAt: Date, policy: AccessDurationPolicy): Date | null {
  if (policy.kind === 'lifetime') return null
  if (policy.kind === 'fixed_days') {
    const expires = new Date(startsAt)
    expires.setUTCDate(expires.getUTCDate() + (policy.value ?? 0))
    return expires
  }
  return addCalendarMonthsUTC(startsAt, policy.value ?? 0)
}

export function snapshotAccessPolicy(args: {
  courseId: number
  courseSlug?: string
  policy: AccessDurationPolicy
  snapshottedAt?: Date
}): AccessPolicySnapshot {
  return {
    ...args.policy,
    courseId: args.courseId,
    courseSlug: args.courseSlug,
    snapshottedAt: (args.snapshottedAt ?? new Date()).toISOString(),
  }
}