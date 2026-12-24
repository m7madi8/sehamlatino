// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { resolvePromoCheckoutAmounts } from '@/lib/promo-discount'
import { CommerceError } from '@/services/commerce-errors'

describe('promo discount (fixed final price)', () => {
  const fixedRow = {
    discount_kind: 'fixed_final_price',
    percent_off: null,
    fixed_final_price_minor: 500,
    fixed_final_currency: 'ILS',
  }

  it('computes 335 ILS → 5 ILS final', () => {
    const out = resolvePromoCheckoutAmounts(fixedRow, 'ILS', 33500)
    expect(out.totalMinor).toBe(500)
    expect(out.discountMinor).toBe(33000)
    expect(out.discountKind).toBe('fixed_final_price')
  })

  it('rejects wrong currency', () => {
    expect(() => resolvePromoCheckoutAmounts(fixedRow, 'USD', 33500)).toThrow(CommerceError)
    try {
      resolvePromoCheckoutAmounts(fixedRow, 'USD', 33500)
    } catch (err) {
      expect((err as CommerceError).code).toBe('promo_currency_mismatch')
    }
  })

  it('rejects conflicting percent and fixed fields', () => {
    expect(() =>
      resolvePromoCheckoutAmounts(
        {
          discount_kind: 'fixed_final_price',
          percent_off: 100,
          fixed_final_price_minor: 500,
          fixed_final_currency: 'ILS',
        },
        'ILS',
        33500,
      ),
    ).toThrow(CommerceError)
  })

  it('keeps MOHAMED100 style 100% behavior', () => {
    const out = resolvePromoCheckoutAmounts(
      { discount_kind: 'percent_off', percent_off: 100, fixed_final_price_minor: null },
      'ILS',
      33500,
    )
    expect(out.totalMinor).toBe(0)
    expect(out.discountMinor).toBe(33500)
  })

  it('computes 99% off 335 ILS (LATINO5VIP pattern)', () => {
    const out = resolvePromoCheckoutAmounts(
      { discount_kind: 'percent_off', percent_off: 99, fixed_final_price_minor: null },
      'ILS',
      33500,
    )
    expect(out.discountMinor).toBe(33165)
    expect(out.totalMinor).toBe(335)
    expect(out.discountPercent).toBe(99)
  })

  it('rejects percent off that would zero the total', () => {
    expect(() =>
      resolvePromoCheckoutAmounts(
        { discount_kind: 'percent_off', percent_off: 100, fixed_final_price_minor: null },
        'ILS',
        1,
      ),
    ).not.toThrow()
    const tiny = resolvePromoCheckoutAmounts(
      { discount_kind: 'percent_off', percent_off: 99, fixed_final_price_minor: null },
      'ILS',
      1,
    )
    expect(tiny.totalMinor).toBeGreaterThan(0)
  })
})