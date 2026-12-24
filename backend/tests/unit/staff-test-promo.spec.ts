// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { assertCourseVisibleForPromoCheckout } from '@/services/promo-checkout'

import {
  isStaffTestPrivatePromoCheckout,
  LATINO5VIP_PROMO_CODE,
  STAFF_TEST_PROMO_CODE,
} from '@/lib/staff-test-promo'
import { assertPromoUsable } from '@/services/promo-checkout'
import { CommerceError } from '@/services/commerce-errors'

describe('staff test promo (MOHAMED100)', () => {
  it('allows only MOHAMED100 on bachata-lady-style', () => {
    expect(isStaffTestPrivatePromoCheckout('MOHAMED100', 'bachata-lady-style')).toBe(true)
    expect(isStaffTestPrivatePromoCheckout(' mohamed 100 ', 'bachata-lady-style')).toBe(true)
    expect(isStaffTestPrivatePromoCheckout('MOHAMED100', 'other-course')).toBe(false)
    expect(isStaffTestPrivatePromoCheckout('OTHER', 'bachata-lady-style')).toBe(false)
  })

  it('does not treat LATINO5VIP as private bachata bypass', () => {
    expect(isStaffTestPrivatePromoCheckout(LATINO5VIP_PROMO_CODE, 'bachata-lady-style')).toBe(false)
    expect(isStaffTestPrivatePromoCheckout('latino5vip', 'other-course')).toBe(false)
  })

  it('allows LATINO5VIP on private courses via visibility helper', () => {
    expect(() =>
      assertCourseVisibleForPromoCheckout(
        { status: 'published', visibility: 'private' },
        LATINO5VIP_PROMO_CODE,
        'any-course',
      ),
    ).not.toThrow()
  })

  it('blocks private course unless staff test promo pair', () => {
    expect(() =>
      assertCourseVisibleForPromoCheckout(
        { status: 'published', visibility: 'private' },
        STAFF_TEST_PROMO_CODE,
        'bachata-lady-style',
      ),
    ).not.toThrow()
    expect(() =>
      assertCourseVisibleForPromoCheckout(
        { status: 'published', visibility: 'private' },
        'OTHERCODE',
        'bachata-lady-style',
      ),
    ).toThrow(CommerceError)
  })

  it('rejects MOHAMED100 promo row when percent is not 100', () => {
    expect(() =>
      assertPromoUsable(
        {
          id: 1,
          code: 'MOHAMED100',
          course_slug: 'bachata-lady-style',
          discount_kind: 'percent_off',
          percent_off: 50,
          fixed_final_price_minor: null,
          fixed_final_currency: null,
          enabled: true,
          max_redemptions_per_student: 1,
          max_total_redemptions: null,
        },
        'bachata-lady-style',
      ),
    ).toThrow(CommerceError)
    try {
      assertPromoUsable(
        {
          id: 1,
          code: 'MOHAMED100',
          course_slug: 'bachata-lady-style',
          discount_kind: 'percent_off',
          percent_off: 50,
          fixed_final_price_minor: null,
          fixed_final_currency: null,
          enabled: true,
          max_redemptions_per_student: 1,
          max_total_redemptions: null,
        },
        'bachata-lady-style',
      )
    } catch (err) {
      expect(err).toBeInstanceOf(CommerceError)
      expect((err as CommerceError).code).toBe('promo_unsupported')
    }
  })
})