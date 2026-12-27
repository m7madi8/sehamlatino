import { parseSelectedPackageFromNotes } from '@/lib/registration-email-payload'
import type { RegistrationServiceKind } from '@/lib/registration-constants'
import type { RegistrationRequest } from '@/payload-types'

/** Authoritative catalog package prices (integer agorot). */
export const CATALOG_PACKAGE_PRICE_MINOR_ILS: Record<string, number> = {
  'lady-style-single': 290_00,
  'lady-style-pack-5': 1_200_00,
  'lady-style-pack-10': 1_900_00,
  /** Group course / workshops (classes-groups.html) */
  'in-person-beginners-solo': 80_000,
  /** Per registrant when selecting the pair rate (one applicant per submission). */
  'in-person-beginners-pair': 70_000,
  /** Per company workshop booking. */
  'in-person-corporate-workshop': 130_000,
}

/** In-person DOM / modal keys → catalog package used for server pricing. */
export const IN_PERSON_PACKAGE_TO_CATALOG_SLUG: Record<string, string> = {
  'in-person-private-single': 'lady-style-single',
  'in-person-private-pack-5': 'lady-style-pack-5',
  'in-person-private-pack-10': 'lady-style-pack-10',
  'in-person-beginners-solo': 'in-person-beginners-solo',
  'in-person-beginners-pair': 'in-person-beginners-pair',
  'in-person-corporate-workshop': 'in-person-corporate-workshop',
}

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

type ServiceSnapshot = {
  slug?: string
  selectedPackageSlug?: string
  packageSelectionKey?: string
}

/**
 * Trusted server-side package identity for pricing (never browser price).
 * Order: snapshot fields → private-lesson service slug → notes `[slug]` → label heuristics.
 */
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