import '@/lib/load-env'
import config from '../src/payload.config'
import { assertLocalDatabaseOpsAllowed } from '@/lib/local-database-guard'
import { COURSES_COLLECTION, GIFT_PRODUCTS_COLLECTION } from '@/lib/constants'
import { getPayload } from 'payload'

/**
 * Seeds gift products aligned with the approved gift modal.
 * Prices are copied from the current studio pages:
 * - private lesson: classes-individual.html#lady-private → 290 ILS; coaching.html single lesson → 87 USD
 * - in-person course: classes-groups.html#beginners → 800 ILS (no USD on that page)
 * - online course: courses.html / online-course.html → 335 ILS / 110 USD
 * Gift checkout is enabled when payment verification is configured.
 */
async function main() {
  assertLocalDatabaseOpsAllowed(process.env, 'seed')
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
      purchasable: true,
      commercialReady: true,
      pricing: [
        { currency: 'ILS' as const, amountMinor: 29000, purchasable: true },
        { currency: 'USD' as const, amountMinor: 8700, purchasable: true },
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
      purchasable: true,
      commercialReady: true,
      pricing: [{ currency: 'ILS' as const, amountMinor: 80000, purchasable: true }],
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
      purchasable: true,
      commercialReady: true,
      pricing: [
        { currency: 'ILS' as const, amountMinor: 33500, purchasable: true },
        { currency: 'USD' as const, amountMinor: 11000, purchasable: true },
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
      await payload.update({
        collection: GIFT_PRODUCTS_COLLECTION,
        id: existing.docs[0].id,
        data: {
          pricing: p.pricing,
          availability: { commercialReady: p.commercialReady, publicListing: true },
        },
        overrideAccess: true,
      })
      console.log(`[seed-gifts] Updated catalog flags for ${p.slug}`)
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