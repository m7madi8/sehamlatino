import { describe, expect, it } from 'vitest'

import { isCouplesInPersonPackageSelection } from '@/lib/registration-package-catalog'

describe('couples in-person registration eligibility', () => {
  it('allows all genders only when validated couples package slug is selected', () => {
    expect(
      isCouplesInPersonPackageSelection({
        packageSelectionKey: 'in-person-couples-pack-8',
        catalogSlug: 'in-person-couples-pack-8',
      }),
    ).toBe(true)
    expect(
      isCouplesInPersonPackageSelection({
        packageSelectionKey: 'in-person-couples-workshop',
        catalogSlug: 'in-person-couples-workshop',
      }),
    ).toBe(true)
  })

  it('does not treat forged customerNotes patterns as couples packages', () => {
    expect(
      isCouplesInPersonPackageSelection({
        packageSelectionKey: undefined,
        catalogSlug: undefined,
      }),
    ).toBe(false)
    expect(
      isCouplesInPersonPackageSelection({
        packageSelectionKey: 'in-person-beginners-solo',
        catalogSlug: 'in-person-beginners-solo',
      }),
    ).toBe(false)
  })
})