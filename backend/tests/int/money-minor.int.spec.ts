// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { assertIntegerMinor, assertIntegerMinorFields, MoneyMinorError } from '@/lib/money-minor'
import { validateCoursePricing } from '@/lib/catalog-currency'

describe('Integer minor-unit money validation', () => {
  it('accepts safe non-negative integers', () => {
    expect(assertIntegerMinor(0)).toBe(0)
    expect(assertIntegerMinor(11000, 'totalMinor')).toBe(11000)
    expect(assertIntegerMinor('250', 'amountMinor')).toBe(250)
  })

  it('rejects fractional, negative, and non-numeric values', () => {
    expect(() => assertIntegerMinor(10.5)).toThrow(MoneyMinorError)
    expect(() => assertIntegerMinor(-1)).toThrow(MoneyMinorError)
    expect(() => assertIntegerMinor(Number.NaN)).toThrow(MoneyMinorError)
    expect(() => assertIntegerMinor('12.3')).toThrow(MoneyMinorError)
    expect(() => assertIntegerMinor(null)).toThrow(MoneyMinorError)
  })

  it('validates field maps', () => {
    expect(() =>
      assertIntegerMinorFields({ subtotalMinor: 100, discountMinor: 0.5 }),
    ).toThrow(/discountMinor/)
  })

  it('rejects fractional catalog pricing', () => {
    const err = validateCoursePricing([
      { currency: 'USD', amountMinor: 99.9 as unknown as number, enabled: true, acceptedForPayment: true },
    ])
    expect(err).toMatch(/integer/i)
  })
})
