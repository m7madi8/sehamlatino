/**
 * Integer minor-unit money helpers (cents / fils / agorot).
 * All persisted `*_minor` values must be finite non-negative integers.
 */

export class MoneyMinorError extends Error {
  readonly code = 'invalid_money_minor'

  constructor(message: string) {
    super(message)
    this.name = 'MoneyMinorError'
  }
}

export function isIntegerMinor(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value)
}

/** Rejects fractional, negative, NaN, Infinity, and non-numeric values. */
export function assertIntegerMinor(
  value: unknown,
  fieldName = 'amountMinor',
  options?: { allowNegative?: boolean },
): number {
  if (typeof value === 'string' && value.trim() !== '' && /^-?\d+$/.test(value.trim())) {
    const parsed = Number(value.trim())
    return assertIntegerMinor(parsed, fieldName, options)
  }
  if (!isIntegerMinor(value)) {
    throw new MoneyMinorError(`${fieldName} must be an integer minor-unit amount.`)
  }
  if (!options?.allowNegative && value < 0) {
    throw new MoneyMinorError(`${fieldName} must be >= 0.`)
  }
  // Stay within numeric(20,0) / safe JS integer range for application math.
  if (!Number.isSafeInteger(value)) {
    throw new MoneyMinorError(`${fieldName} exceeds safe integer range.`)
  }
  return value
}

export function assertIntegerMinorFields(
  fields: Record<string, unknown>,
  options?: { allowNegative?: boolean },
): void {
  for (const [name, value] of Object.entries(fields)) {
    if (value === undefined || value === null) continue
    assertIntegerMinor(value, name, options)
  }
}
