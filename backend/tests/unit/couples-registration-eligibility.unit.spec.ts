import { describe, expect, it } from 'vitest'

import {
  checkAudienceEligibility,
  isCouplesInPersonRegistration,
} from '@/lib/audience-eligibility'

describe('couples in-person registration eligibility', () => {
  it('detects couples package markers in registration notes', () => {
    expect(
      isCouplesInPersonRegistration('الرزمة المختارة: رزمة 8 لقاءات [in-person-couples-pack-8]'),
    ).toBe(true)
    expect(
      isCouplesInPersonRegistration('Selected package: Couples workshop [in-person-couples-workshop]'),
    ).toBe(true)
    expect(isCouplesInPersonRegistration('الرزمة المختارة: رزمة 5 دروس خاصة')).toBe(false)
    expect(isCouplesInPersonRegistration(null)).toBe(false)
  })

  it('still blocks male applicants on female-only lady style programs', () => {
    expect(checkAudienceEligibility('female_only', 'male')).toEqual({
      ok: false,
      code: 'eligibility_blocked',
      reason: 'gender_mismatch',
    })
    expect(checkAudienceEligibility('female_only', 'female')).toEqual({ ok: true })
  })
})
