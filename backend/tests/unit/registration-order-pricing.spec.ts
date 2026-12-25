import { describe, expect, it } from 'vitest'

import {
  parseStaffIlsMajorToMinor,
  resolvePackageCatalogPriceMinor,
} from '@/lib/registration-order-pricing'

describe('registration order pricing', () => {
  it('maps lady-style-single to 29000 minor', () => {
    expect(resolvePackageCatalogPriceMinor('lady-style-single')).toBe(290_00)
  })

  it('converts staff ILS major to minor', () => {
    expect(parseStaffIlsMajorToMinor(290)).toBe(290_00)
    expect(parseStaffIlsMajorToMinor(1900)).toBe(190_000)
  })
})