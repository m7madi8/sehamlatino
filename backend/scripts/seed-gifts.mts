import config from '../src/payload.config'
import { COURSES_COLLECTION, GIFT_PRODUCTS_COLLECTION } from '@/lib/constants'
import { getPayload } from 'payload'

/**
 * Seeds gift products aligned with the approved gift modal.
 * Online course prices mirror the static gift page (₪335 / $110) — not invented in backend logic.
 * In-person gifts remain non-purchasable until commercial sign-off.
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
        { currency: 'ILS', amountMinor: 33500, purchasable: false },
        { currency: 'USD', amountMinor: 11000, purchasable: false },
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
      console.log(`[seed-gifts] Skip existing ${p.slug}`)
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