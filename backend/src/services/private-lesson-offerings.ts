import type { Payload } from 'payload'

import type { CatalogLocale } from '@/lib/catalog-dto'
import { pickLocalized } from '@/lib/catalog-dto'
import {
  PRIVATE_LESSON_OFFERINGS_COLLECTION,
  type PrivateLessonOfferingStatus,
} from '@/lib/private-lesson-constants'

export type PublicPrivateLessonOffering = {
  slug: string
  title: string
  description?: string
  sessionCount: number
}

export async function listPublishedPrivateLessonOfferings(
  payload: Payload,
  locale: CatalogLocale,
): Promise<PublicPrivateLessonOffering[]> {
  const rows = await payload.find({
    collection: PRIVATE_LESSON_OFFERINGS_COLLECTION,
    where: { status: { equals: 'published' satisfies PrivateLessonOfferingStatus } },
    sort: 'sortOrder',
    limit: 50,
    locale,
    fallbackLocale: 'ar',
    overrideAccess: true,
    depth: 0,
  })

  return rows.docs.map((doc) => {
    const title =
      pickLocalized(doc as unknown as Record<string, unknown>, locale, 'title') ??
      (typeof doc.title === 'string' ? doc.title : doc.slug)
    const description =
      pickLocalized(doc as unknown as Record<string, unknown>, locale, 'description') ||
      (typeof doc.description === 'string' ? doc.description : undefined)
    return { slug: doc.slug, title, description, sessionCount: doc.sessionCount }
  })
}