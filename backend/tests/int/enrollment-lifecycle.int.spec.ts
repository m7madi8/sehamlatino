// @vitest-environment node
import { describe, expect, it } from 'vitest'

import {
  getEffectiveEnrollmentStatus,
  hasLearningAccess,
  LIVE_ENROLLMENT_STATUSES,
} from '@/lib/enrollment-lifecycle'

describe('Enrollment lifecycle integrity semantics', () => {
  it('treats persisted expired as expired without learning access', () => {
    const effective = getEffectiveEnrollmentStatus({
      status: 'expired',
      startsAt: new Date(Date.now() - 86_400_000).toISOString(),
      expiresAt: new Date(Date.now() - 3_600_000).toISOString(),
    })
    expect(effective).toBe('expired')
    expect(hasLearningAccess(effective)).toBe(false)
  })

  it('still derives expired from active + past expiresAt before compaction', () => {
    const effective = getEffectiveEnrollmentStatus({
      status: 'active',
      startsAt: new Date(Date.now() - 86_400_000).toISOString(),
      expiresAt: new Date(Date.now() - 1_000).toISOString(),
    })
    expect(effective).toBe('expired')
  })

  it('limits live entitlement slots to scheduled/active only', () => {
    expect(LIVE_ENROLLMENT_STATUSES).toEqual(['scheduled', 'active'])
  })
})
