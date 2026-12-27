import { describe, expect, it } from 'vitest'

import {
  catalogPackagePriceMinor,
  IN_PERSON_PACKAGE_TO_CATALOG_SLUG,
  normalizePackageSelectionToCatalogSlug,
  resolveRegistrationPackageSlug,
} from '@/lib/registration-package-catalog'
import { minorToHypAmountString } from '@/services/hyp/currency'

describe('registration package catalog', () => {
  it('maps in-person-private-single to lady-style-single', () => {
    expect(IN_PERSON_PACKAGE_TO_CATALOG_SLUG['in-person-private-single']).toBe('lady-style-single')
    expect(normalizePackageSelectionToCatalogSlug('in-person-private-single')).toBe('lady-style-single')
  })

  it('maps in-person group packages to authoritative catalog slugs and prices', () => {
    expect(normalizePackageSelectionToCatalogSlug('in-person-beginners-solo')).toBe(
      'in-person-beginners-solo',
    )
    expect(normalizePackageSelectionToCatalogSlug('in-person-beginners-pair')).toBe(
      'in-person-beginners-pair',
    )
    expect(normalizePackageSelectionToCatalogSlug('in-person-corporate-workshop')).toBe(
      'in-person-corporate-workshop',
    )
    expect(catalogPackagePriceMinor('in-person-beginners-solo')).toBe(80_000)
    expect(catalogPackagePriceMinor('in-person-beginners-pair')).toBe(70_000)
    expect(catalogPackagePriceMinor('in-person-corporate-workshop')).toBe(130_000)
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