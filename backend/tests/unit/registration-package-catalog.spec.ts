import { describe, expect, it } from 'vitest'

import {
  assertPackageSelectionMatchesService,
  BACHATA_LADY_STYLE_IN_PERSON_SERVICE_SLUG,
  catalogPackagePriceMinor,
  IN_PERSON_PACKAGE_TO_CATALOG_SLUG,
  isCouplesInPersonPackageSelection,
  normalizePackageSelectionToCatalogSlug,
  PUBLISHED_IN_PERSON_DOM_PACKAGE_KEYS,
  resolveRegistrationPackageSlug,
} from '@/lib/registration-package-catalog'
import { minorToHypAmountString } from '@/services/hyp/currency'

describe('registration package catalog', () => {
  it('lists every published in-person DOM package key', () => {
    expect(PUBLISHED_IN_PERSON_DOM_PACKAGE_KEYS).toHaveLength(12)
  })

  it('maps all in-person DOM keys to catalog slugs with published prices', () => {
    const expectedMinor: Record<string, number> = {
      'in-person-private-single': 290_00,
      'in-person-private-pack-5': 1_200_00,
      'in-person-private-pack-10': 1_900_00,
      'in-person-friends-workshop': 50_000,
      'in-person-beginners-solo': 80_000,
      'in-person-beginners-pair': 70_000,
      'in-person-corporate-workshop': 130_000,
      'in-person-couples-pack-8': 304_000,
      'in-person-couples-pack-12': 420_000,
      'in-person-couples-pack-17': 544_000,
      'in-person-couples-workshop': 50_000,
      'in-person-couples-group-course': 180_000,
    }
    for (const domKey of PUBLISHED_IN_PERSON_DOM_PACKAGE_KEYS) {
      const catalog = normalizePackageSelectionToCatalogSlug(domKey)
      expect(catalog).toBe(IN_PERSON_PACKAGE_TO_CATALOG_SLUG[domKey])
      expect(catalogPackagePriceMinor(catalog!)).toBe(expectedMinor[domKey])
    }
  })

  it('identifies couples packages only from validated selection', () => {
    expect(
      isCouplesInPersonPackageSelection({
        packageSelectionKey: 'in-person-couples-workshop',
        catalogSlug: 'in-person-couples-workshop',
      }),
    ).toBe(true)
    expect(
      isCouplesInPersonPackageSelection({
        packageSelectionKey: 'in-person-beginners-solo',
        catalogSlug: 'in-person-beginners-solo',
      }),
    ).toBe(false)
  })

  it('binds in-person DOM packages to bachata studio offering only', () => {
    expect(
      assertPackageSelectionMatchesService({
        rawPackageKey: 'in-person-beginners-solo',
        catalogSlug: 'in-person-beginners-solo',
        serviceKind: 'studio_offering',
        serviceSlug: BACHATA_LADY_STYLE_IN_PERSON_SERVICE_SLUG,
        locale: 'en',
      }).ok,
    ).toBe(true)
  })

  it('rejects unknown in-person package keys', () => {
    expect(normalizePackageSelectionToCatalogSlug('in-person-not-real')).toBeUndefined()
  })

  it('resolves legacy Arabic notes without bracket slug', () => {
    const slug = resolveRegistrationPackageSlug({
      serviceKind: 'studio_offering',
      customerNotes: 'الرزمة المختارة: الدرس الخاص الواحد',
      serviceSnapshot: {
        slug: 'bachata-lady-style-in-person',
        pricingMode: 'quote_required',
      },
    } as import('@/payload-types').RegistrationRequest)
    expect(slug).toBe('lady-style-single')
  })

  it('converts 29000 agorot to Hyp Amount 290', () => {
    expect(minorToHypAmountString(290_00)).toBe('290')
  })
})