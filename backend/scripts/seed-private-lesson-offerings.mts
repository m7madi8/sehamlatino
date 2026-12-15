import config from '../src/payload.config'
import { PRIVATE_LESSON_OFFERINGS_COLLECTION } from '@/lib/constants'
import { getPayload } from 'payload'

const OFFERINGS = [
  { slug: 'private-intro', sessionCount: 1, sortOrder: 10, titleAr: 'درس خاص واحد', titleEn: 'Single private lesson' },
  { slug: 'private-pack-5', sessionCount: 5, sortOrder: 20, titleAr: 'رزمة 5 دروس', titleEn: '5-lesson package' },
  { slug: 'private-path-12', sessionCount: 12, sortOrder: 30, titleAr: 'مسار 12 جلسة', titleEn: '12-session path' },
]

async function main() {
  const payload = await getPayload({ config: await config })
  for (const o of OFFERINGS) {
    const existing = await payload.find({
      collection: PRIVATE_LESSON_OFFERINGS_COLLECTION,
      where: { slug: { equals: o.slug } },
      limit: 1,
      overrideAccess: true,
    })
    if (existing.docs[0]) {
      console.log(`[seed-plr] Skip ${o.slug}`)
      continue
    }
    const created = await payload.create({
      collection: PRIVATE_LESSON_OFFERINGS_COLLECTION,
      data: {
        slug: o.slug,
        sessionCount: o.sessionCount,
        status: 'published',
        sortOrder: o.sortOrder,
        title: o.titleAr,
      },
      locale: 'ar',
      overrideAccess: true,
    })
    await payload.update({
      collection: PRIVATE_LESSON_OFFERINGS_COLLECTION,
      id: created.id,
      locale: 'en',
      data: { title: o.titleEn },
      overrideAccess: true,
    })
    console.log(`[seed-plr] Created ${o.slug}`)
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})