import { addCalendarMonthsUTC, computeExpiresAtUTC } from '@/lib/access-policy-snapshot'
import { getEffectiveEnrollmentStatus } from '@/lib/enrollment-lifecycle'

import { describe, it, expect } from 'vitest'

describe('Access policy calendar arithmetic (UTC)', () => {
  it('Jan 31 + 1 month clamps to February end', () => {
    const start = new Date('2025-01-31T12:00:00.000Z')
    const end = addCalendarMonthsUTC(start, 1)
    expect(end.toISOString()).toBe('2025-02-28T12:00:00.000Z')
  })

  it('Jan 31 + 1 month in leap year clamps to Feb 29', () => {
    const start = new Date('2024-01-31T12:00:00.000Z')
    const end = addCalendarMonthsUTC(start, 1)
    expect(end.toISOString()).toBe('2024-02-29T12:00:00.000Z')
  })

  it('computes 12 calendar months from the verified payment timestamp', () => {
    const start = new Date('2025-03-15T12:34:56.789Z')
    const expires = computeExpiresAtUTC(start, { kind: 'calendar_months', value: 12 })
    expect(expires?.toISOString()).toBe('2026-03-15T12:34:56.789Z')
  })

  it('clamps a leap-day payment timestamp to the last day of February one year later', () => {
    const verifiedAt = new Date('2024-02-29T12:00:00.000Z')
    const expires = computeExpiresAtUTC(verifiedAt, { kind: 'calendar_months', value: 12 })
    expect(expires?.toISOString()).toBe('2025-02-28T12:00:00.000Z')
  })

  it('denies access exactly at expiration boundary', () => {
    const expiresAt = '2025-06-01T00:00:00.000Z'
    const effective = getEffectiveEnrollmentStatus(
      {
        status: 'active',
        startsAt: '2025-01-01T00:00:00.000Z',
        expiresAt,
      },
      new Date(expiresAt),
    )
    expect(effective).toBe('expired')
  })
})
