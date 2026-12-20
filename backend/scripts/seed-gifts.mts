import config from '../src/payload.config'
import { COURSES_COLLECTION, GIFT_PRODUCTS_COLLECTION } from '@/lib/constants'
import { getPayload } from 'payload'

/**
 * Seeds gift products aligned with the approved gift modal.
 * Prices are copied from the current studio pages:
 * - private lesson: classes-individual.html#lady-private → 290 ILS; coaching.html single lesson → 87 USD
 * - in-person course: classes-groups.html#beginners → 800 ILS (no USD on that page)
 * - online course: courses.html / online-course.html → 335 ILS / 110 USD
 * Gifts remain non-purchasable until commercial sign-off.
 */
async function main() {
  const payload = await getPayload({ config: await config })

  const course = await payload.find({
    collection: COURSES_COLLECTION,
    where: { slug: { equals: 'bachata-lady-style' } },
    limit: 1,
    overrideAccess: true,
  })
  const courseId = course.docs[0]?.id

  const products = [
    {
      slug: 'private-lesson-gift',
      giftType: 'private_lesson' as const,
      modalProgramValue: 'private-lesson',
      fulfillmentMode: 'manual_private' as const,
      sortOrder: 1,
      titleEn: 'Private lesson gift',
      titleAr: 'هدية درس برايفت',
      purchasable: false,
      commercialReady: false,
      pricing: [
        { currency: 'ILS' as const, amountMinor: 29000, purchasable: false },
        { currency: 'USD' as const, amountMinor: 8700, purchasable: false },
      ],
    },
    {
      slug: 'studio-course-gift',
      giftType: 'studio_course' as const,
      modalProgramValue: 'in-person-course',
      fulfillmentMode: 'manual_studio' as const,
      sortOrder: 2,
      titleEn: 'Studio course gift',
      titleAr: 'هدية كورس حضوري',
      purchasable: false,
      commercialReady: false,
      pricing: [{ currency: 'ILS' as const, amountMinor: 80000, purchasable: false }],
    },
    {
      slug: 'online-course-gift',
      giftType: 'online_course' as const,
      modalProgramValue: 'online-course',
      fulfillmentMode: 'digital_course' as const,
      sortOrder: 3,
      relatedCourse: courseId,
      titleEn: 'Online course gift',
      titleAr: 'هدية كورس أونلاين',
      purchasable: false,
      commercialReady: false,
      pricing: [
        { currency: 'ILS' as const, amountMinor: 33500, purchasable: false },
        { currency: 'USD' as const, amountMinor: 11000, purchasable: false },
      ],
    },
  ]

  for (const p of products) {
    const existing = await payload.find({
      collection: GIFT_PRODUCTS_COLLECTION,
      where: { slug: { equals: p.slug } },
      limit: 1,
      overrideAccess: true,
    })
    if (existing.docs[0]) {
      const currentPricing = existing.docs[0].pricing ?? []
      const currentKey = currentPricing
        .map((row) => `${row.currency}:${row.amountMinor}`)
        .sort()
        .join('|')
      const nextKey = (p.pricing ?? [])
        .map((row) => `${row.currency}:${row.amountMinor}`)
        .sort()
        .join('|')
      if ((p.pricing?.length ?? 0) > 0 && currentKey !== nextKey) {
        await payload.update({
          collection: GIFT_PRODUCTS_COLLECTION,
          id: existing.docs[0].id,
          data: { pricing: p.pricing },
          overrideAccess: true,
        })
        console.log(`[seed-gifts] Updated page prices for ${p.slug}`)
      } else {
        console.log(`[seed-gifts] Skip existing ${p.slug}`)
      }
      continue
    }

    const doc = await payload.create({
      collection: GIFT_PRODUCTS_COLLECTION,
      data: {
        slug: p.slug,
        giftType: p.giftType,
        modalProgramValue: p.modalProgramValue,
        fulfillmentMode: p.fulfillmentMode,
        sortOrder: p.sortOrder,
        status: 'published',
        relatedCourse: p.relatedCourse,
        availability: { commercialReady: p.commercialReady, publicListing: true },
        pricing: p.pricing ?? [],
        title: p.titleEn,
      },
      locale: 'en',
      overrideAccess: true,
    })

    await payload.update({
      collection: GIFT_PRODUCTS_COLLECTION,
      id: doc.id,
      data: { title: p.titleAr },
      locale: 'ar',
      overrideAccess: true,
    })

    console.log(`[seed-gifts] Created ${p.slug}`)
  }

  console.log('[seed-gifts] Done.')
  process.exit(0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})