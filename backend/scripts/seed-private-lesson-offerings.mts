import '@/lib/load-env'
import config from '../src/payload.config'
import { assertLocalDatabaseOpsAllowed } from '@/lib/local-database-guard'
import { PRIVATE_LESSON_OFFERINGS_COLLECTION } from '@/lib/constants'
import { getPayload } from 'payload'

/** Online / individual offerings only — no couples (couples are in-person). */
const OFFERINGS = [
  {
    slug: 'lady-style-single',
    sessionCount: 1,
    sortOrder: 10,
    titleAr: 'درس ليدي ستايل — درس واحد',
    titleEn: 'Lady Style — single lesson',
  },
  {
    slug: 'lady-style-pack-5',
    sessionCount: 5,
    sortOrder: 20,
    titleAr: 'رزمة 5 دروس — ليدي ستايل',
    titleEn: 'Lady Style — 5-lesson package',
  },
  {
    slug: 'lady-style-pack-10',
    sessionCount: 10,
    sortOrder: 30,
    titleAr: 'رزمة 10 دروس — ليدي ستايل',
    titleEn: 'Lady Style — 10-lesson package',
  },
  {
    slug: 'friends-workshop',
    sessionCount: 1,
    sortOrder: 40,
    titleAr: 'ورشة لصديقتين',
    titleEn: 'Workshop for two friends',
  },
]

async function main() {
  assertLocalDatabaseOpsAllowed(process.env, 'seed')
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
