/** Who may register for a service — configured per catalog item, not assumed site-wide. */
export const AUDIENCE_ELIGIBILITY_VALUES = ['all', 'female_only', 'male_only'] as const
export type AudienceEligibility = (typeof AUDIENCE_ELIGIBILITY_VALUES)[number]

export const APPLICANT_GENDER_VALUES = ['female', 'male', 'other', 'prefer_not_say'] as const
export type ApplicantGender = (typeof APPLICANT_GENDER_VALUES)[number]

export type EligibilityCheckResult =
  | { ok: true }
  | { ok: false; code: 'eligibility_blocked'; reason: 'gender_mismatch' }

const COUPLES_PACKAGE_NOTE = /\[in-person-couples-[a-z0-9-]+\]/i

/** Couples programs share the in-person studio offering but are open to all genders. */
export function isCouplesInPersonRegistration(notes: string | null | undefined): boolean {
  return typeof notes === 'string' && COUPLES_PACKAGE_NOTE.test(notes)
}

export function checkAudienceEligibility(
  policy: AudienceEligibility | null | undefined,
  gender: ApplicantGender,
): EligibilityCheckResult {
  const rule = policy ?? 'all'
  if (rule === 'all') return { ok: true }
  if (rule === 'female_only') {
    if (gender !== 'female') {
      return { ok: false, code: 'eligibility_blocked', reason: 'gender_mismatch' }
    }
    return { ok: true }
  }
  if (rule === 'male_only') {
    if (gender !== 'male') {
      return { ok: false, code: 'eligibility_blocked', reason: 'gender_mismatch' }
    }
    return { ok: true }
  }
  return { ok: true }
}