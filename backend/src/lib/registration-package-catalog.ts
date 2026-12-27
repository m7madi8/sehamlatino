import { parseSelectedPackageFromNotes } from '@/lib/registration-email-payload'
import type { RegistrationServiceKind } from '@/lib/registration-constants'
import type { RegistrationRequest } from '@/payload-types'

/** Published in-person studio offering (classes-*.html `data-registration-slug`). */
export const BACHATA_LADY_STYLE_IN_PERSON_SERVICE_SLUG = 'bachata-lady-style-in-person'

/** Authoritative catalog package prices (integer agorot). */
export const CATALOG_PACKAGE_PRICE_MINOR_ILS: Record<string, number> = {
  'lady-style-single': 290_00,
  'lady-style-pack-5': 1_200_00,
  'lady-style-pack-10': 1_900_00,
  'in-person-beginners-solo': 80_000,
  'in-person-beginners-pair': 70_000,
  'in-person-corporate-workshop': 130_000,
  'in-person-friends-workshop': 50_000,
  'in-person-couples-pack-8': 304_000,
  'in-person-couples-pack-12': 420_000,
  'in-person-couples-pack-17': 544_000,
  'in-person-couples-workshop': 50_000,
  'in-person-couples-group-course': 180_000,
}

/** In-person DOM / modal keys → catalog package used for server pricing. */
export const IN_PERSON_PACKAGE_TO_CATALOG_SLUG: Record<string, string> = {
  'in-person-private-single': 'lady-style-single',
  'in-person-private-pack-5': 'lady-style-pack-5',
  'in-person-private-pack-10': 'lady-style-pack-10',
  'in-person-friends-workshop': 'in-person-friends-workshop',
  'in-person-beginners-solo': 'in-person-beginners-solo',
  'in-person-beginners-pair': 'in-person-beginners-pair',
  'in-person-corporate-workshop': 'in-person-corporate-workshop',
  'in-person-couples-pack-8': 'in-person-couples-pack-8',
  'in-person-couples-pack-12': 'in-person-couples-pack-12',
  'in-person-couples-pack-17': 'in-person-couples-pack-17',
  'in-person-couples-workshop': 'in-person-couples-workshop',
  'in-person-couples-group-course': 'in-person-couples-group-course',
}

const COUPLES_CATALOG_PREFIX = 'in-person-couples-'

/** Fallback when notes lack `[slug]` but label is known (legacy submissions). */
const PACKAGE_LABEL_TO_CATALOG_SLUG: Record<string, string> = {
  'الدرس الخاص الواحد': 'lady-style-single',
  'درس ليدي ستايل — درس واحد': 'lady-style-single',
  'lady style — single lesson': 'lady-style-single',
}

export function isKnownCatalogPackageSlug(slug: string | undefined | null): boolean {
  if (!slug) return false
  const key = slug.trim().toLowerCase()
  return Object.prototype.hasOwnProperty.call(CATALOG_PACKAGE_PRICE_MINOR_ILS, key)
}

export function isInPersonDomPackageKey(raw: string | undefined | null): boolean {
  const key = String(raw ?? '').trim().toLowerCase()
  return key.length > 0 && Object.prototype.hasOwnProperty.call(IN_PERSON_PACKAGE_TO_CATALOG_SLUG, key)
}

export function normalizePackageSelectionToCatalogSlug(
  raw: string | undefined | null,
): string | undefined {
  const key = String(raw ?? '').trim()
  if (!key) return undefined
  const lower = key.toLowerCase()
  if (isKnownCatalogPackageSlug(lower)) return lower
  const mapped = IN_PERSON_PACKAGE_TO_CATALOG_SLUG[lower]
  if (mapped && isKnownCatalogPackageSlug(mapped)) return mapped
  return undefined
}

/**
 * Couples in-person programs (open to all genders). Uses only validated submit-time
 * package identity — never customerNotes.
 */
export function isCouplesInPersonPackageSelection(params: {
  packageSelectionKey?: string | null
  catalogSlug?: string | null
}): boolean {
  const raw = params.packageSelectionKey?.trim().toLowerCase()
  if (raw && isInPersonDomPackageKey(raw) && raw.startsWith(COUPLES_CATALOG_PREFIX)) {
    return true
  }
  const catalog = params.catalogSlug?.trim().toLowerCase()
  return Boolean(catalog && catalog.startsWith(COUPLES_CATALOG_PREFIX) && isKnownCatalogPackageSlug(catalog))
}

export type PackageServiceBindingResult =
  | { ok: true }
  | { ok: false; code: 'package_service_mismatch'; message: string }

export function assertPackageSelectionMatchesService(params: {
  rawPackageKey?: string
  catalogSlug: string
  serviceKind: RegistrationServiceKind
  serviceSlug: string
  locale: 'ar' | 'en'
}): PackageServiceBindingResult {
  const raw = params.rawPackageKey?.trim().toLowerCase()
  const catalog = params.catalogSlug.trim().toLowerCase()
  const serviceSlug = params.serviceSlug.trim()

  if (raw && isInPersonDomPackageKey(raw)) {
    const expectedCatalog = IN_PERSON_PACKAGE_TO_CATALOG_SLUG[raw]
    if (expectedCatalog !== catalog) {
      return mismatch(params.locale)
    }
    if (
      params.serviceKind !== 'studio_offering' ||
      serviceSlug !== BACHATA_LADY_STYLE_IN_PERSON_SERVICE_SLUG
    ) {
      return mismatch(params.locale)
    }
    return { ok: true }
  }

  if (raw && isKnownCatalogPackageSlug(raw) && !isInPersonDomPackageKey(raw)) {
    if (params.serviceKind !== 'private_lesson_offering') {
      return mismatch(params.locale)
    }
    const fromService = normalizePackageSelectionToCatalogSlug(serviceSlug)
    if (fromService !== catalog) {
      return mismatch(params.locale)
    }
    return { ok: true }
  }

  return { ok: true }
}

function mismatch(locale: 'ar' | 'en'): PackageServiceBindingResult {
  return {
    ok: false,
    code: 'package_service_mismatch',
    message:
      locale === 'en'
        ? 'This package is not available for the selected service.'
        : 'الرزمة المختارة غير متاحة لهذه الخدمة.',
  }
}

type ServiceSnapshot = {
  slug?: string
  selectedPackageSlug?: string
  packageSelectionKey?: string
}

export function resolveRegistrationPackageSlug(doc: RegistrationRequest): string | undefined {
  const snap = doc.serviceSnapshot as ServiceSnapshot | null
  const fromSnap =
    normalizePackageSelectionToCatalogSlug(snap?.selectedPackageSlug) ??
    normalizePackageSelectionToCatalogSlug(snap?.packageSelectionKey)
  if (fromSnap) return fromSnap

  const kind = doc.serviceKind as RegistrationServiceKind
  if (kind === 'private_lesson_offering' && snap?.slug) {
    const fromService = normalizePackageSelectionToCatalogSlug(snap.slug)
    if (fromService) return fromService
  }

  const fromNotes = parseSelectedPackageFromNotes(doc.customerNotes)
  if (fromNotes.packageSlug) {
    const norm = normalizePackageSelectionToCatalogSlug(fromNotes.packageSlug)
    if (norm) return norm
  }

  const notes = String(doc.customerNotes ?? '').trim()
  if (notes) {
    for (const [label, catalogSlug] of Object.entries(PACKAGE_LABEL_TO_CATALOG_SLUG)) {
      if (notes.includes(label)) return catalogSlug
    }
  }

  return undefined
}

export function catalogPackagePriceMinor(catalogSlug: string | undefined): number | null {
  if (!catalogSlug) return null
  const hit = CATALOG_PACKAGE_PRICE_MINOR_ILS[catalogSlug.trim().toLowerCase()]
  return typeof hit === 'number' && hit > 0 ? hit : null
}

export const PUBLISHED_IN_PERSON_DOM_PACKAGE_KEYS = Object.freeze(
  Object.keys(IN_PERSON_PACKAGE_TO_CATALOG_SLUG),
) as readonly string[]