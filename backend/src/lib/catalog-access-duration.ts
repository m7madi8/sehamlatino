export const ACCESS_DURATION_KINDS = ['calendar_months', 'fixed_days', 'lifetime'] as const
export type AccessDurationKind = (typeof ACCESS_DURATION_KINDS)[number]

export type AccessDurationPolicy = {
  kind: AccessDurationKind
  /** Required for calendar_months (e.g. 12) or fixed_days (e.g. 365). Ignored for lifetime. */
  value?: number | null
}

export function validateAccessDuration(policy: AccessDurationPolicy): string | null {
  if (!ACCESS_DURATION_KINDS.includes(policy.kind)) return 'Invalid access duration kind.'
  if (policy.kind === 'lifetime') return null
  if (!Number.isInteger(policy.value) || (policy.value ?? 0) < 1) {
    return 'Access duration value must be a positive integer.'
  }
  return null
}

export function serializeAccessDuration(policy: AccessDurationPolicy): Record<string, unknown> {
  return {
    kind: policy.kind,
    value: policy.kind === 'lifetime' ? null : policy.value ?? null,
    label:
      policy.kind === 'lifetime'
        ? 'Lifetime access'
        : policy.kind === 'calendar_months'
          ? `${policy.value} calendar months`
          : `${policy.value} days`,
  }
}