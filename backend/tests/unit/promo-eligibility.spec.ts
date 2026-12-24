// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { GLOBAL_PROMO_COURSE_SLUG } from '@/lib/latino5vip-promo'
import { rejectPromoOnGiftCheckout, assertPromoUsableForPaidService } from '@/services/promo-eligibility'
import { CommerceError } from '@/services/commerce-errors'

describe('promo eligibility (gifts + global scope)', () => {
  it('rejects any promo on gift checkout', () => {
    expect(() => rejectPromoOnGiftCheckout('LATINO5VIP')).toThrow(CommerceError)
    try {
      rejectPromoOnGiftCheckout('LATINO5VIP')
    } catch (err) {
      expect((err as CommerceError).code).toBe('promo_gift_excluded')
    }
    expect(() => rejectPromoOnGiftCheckout('')).not.toThrow()
  })

  it('accepts global promo for any paid service slug', () => {
    expect(() =>
      assertPromoUsableForPaidService(
        {
          id: 1,
          code: 'LATINO5VIP',
          course_slug: GLOBAL_PROMO_COURSE_SLUG,
          discount_kind: 'percent_off',
          percent_off: 99,
          fixed_final_price_minor: null,
          fixed_final_currency: null,
          enabled: true,
          max_redemptions_per_student: 999999,
          max_total_redemptions: null,
          repeatable_per_student: true,
        },
        'any-studio-offering-slug',
      ),
    ).not.toThrow()
  })
})