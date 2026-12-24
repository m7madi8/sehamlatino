import '@/lib/load-env'
import config from '../src/payload.config'
import { assertLocalDatabaseOpsAllowed } from '@/lib/local-database-guard'
import {
  COURSES_COLLECTION,
  PRIVATE_LESSON_OFFERINGS_COLLECTION,
  SERVICE_OFFERINGS_COLLECTION,
} from '@/lib/constants'
import { getPayload } from 'payload'

/**
 * Idempotent registration catalog for local/test only.
 * Maps live studio slugs → Payload rows (does not create marketing copy).
 */
function assertSafeToSeed() {
  assertLocalDatabaseOpsAllowed(process.env, 'seed')
}

async function upsertServiceOffering(
  payload: Awaited<ReturnType<typeof getPayload>>,
  row: {
    slug: string
    kind: 'in_person_course' | 'self_development'
    sortOrder: number
    titleEn: string
    titleAr: string
    audienceEligibility: 'all' | 'female_only' | 'male_only'
  },
) {
  const existing = await payload.find({
    collection: SERVICE_OFFERINGS_COLLECTION,
    where: { slug: { equals: row.slug } },
    limit: 1,
    overrideAccess: true,
  })
  if (existing.docs[0]) {
    await payload.update({
      collection: SERVICE_OFFERINGS_COLLECTION,
      id: existing.docs[0].id,
      data: {
        status: 'published',
        kind: row.kind,
        sortOrder: row.sortOrder,
        audienceEligibility: row.audienceEligibility,
        pricingMode: 'quote_required',
      },
      overrideAccess: true,
    })
    console.log(`[seed-registration-catalog] Updated service-offering ${row.slug}`)
    return
  }
  const doc = await payload.create({
    collection: SERVICE_OFFERINGS_COLLECTION,
    data: {
      slug: row.slug,
      kind: row.kind,
      status: 'published',
      sortOrder: row.sortOrder,
      audienceEligibility: row.audienceEligibility,
      pricingMode: 'quote_required',
      title: row.titleEn,
    },
    locale: 'en',
    overrideAccess: true,
  })
  await payload.update({
    collection: SERVICE_OFFERINGS_COLLECTION,
    id: doc.id,
    data: { title: row.titleAr },
    locale: 'ar',
    overrideAccess: true,
  })
  console.log(`[seed-registration-catalog] Created service-offering ${row.slug}`)
}

async function upsertPlrOffering(
  payload: Awaited<ReturnType<typeof getPayload>>,
  row: {
    slug: string
    sessionCount: number
    sortOrder: number
    titleEn: string
    titleAr: string
    audienceEligibility: 'all' | 'female_only' | 'male_only'
  },
) {
  const existing = await payload.find({
    collection: PRIVATE_LESSON_OFFERINGS_COLLECTION,
    where: { slug: { equals: row.slug } },
    limit: 1,
    overrideAccess: true,
  })
  if (existing.docs[0]) {
    await payload.update({
      collection: PRIVATE_LESSON_OFFERINGS_COLLECTION,
      id: existing.docs[0].id,
      data: {
        status: 'published',
        sessionCount: row.sessionCount,
        sortOrder: row.sortOrder,
        audienceEligibility: row.audienceEligibility,
        pricingMode: 'quote_required',
      },
      overrideAccess: true,
    })
    console.log(`[seed-registration-catalog] Updated PLR offering ${row.slug}`)
    return
  }
  const doc = await payload.create({
    collection: PRIVATE_LESSON_OFFERINGS_COLLECTION,
    data: {
      slug: row.slug,
      sessionCount: row.sessionCount,
      status: 'published',
      sortOrder: row.sortOrder,
      audienceEligibility: row.audienceEligibility,
      pricingMode: 'quote_required',
      title: row.titleEn,
    },
    locale: 'en',
    overrideAccess: true,
  })
  await payload.update({
    collection: PRIVATE_LESSON_OFFERINGS_COLLECTION,
    id: doc.id,
    data: { title: row.titleAr },
    locale: 'ar',
    overrideAccess: true,
  })
  console.log(`[seed-registration-catalog] Created PLR offering ${row.slug}`)
}

async function patchOnlineCourse(payload: Awaited<ReturnType<typeof getPayload>>) {
  const found = await payload.find({
    collection: COURSES_COLLECTION,
    where: { slug: { equals: 'bachata-lady-style' } },
    limit: 1,
    overrideAccess: true,
  })
  const course = found.docs[0]
  if (!course) {
    console.warn('[seed-registration-catalog] Course bachata-lady-style missing — skip course flags.')
    return
  }
  await payload.update({
    collection: COURSES_COLLECTION,
    id: course.id,
    data: {
      purchasable: true,
      audienceEligibility: 'female_only',
      registrationPricingMode: 'fixed',
    },
    overrideAccess: true,
  })
  console.log('[seed-registration-catalog] Patched course bachata-lady-style registration flags.')
}

async function main() {
  await assertSafeToSeed()
  // Avoid interactive Drizzle push during one-shot catalog seed on local Postgres.
  process.env.APP_ENV = 'test'
  process.env.PAYLOAD_MIGRATING = 'true'
  if (process.env.DATABASE_URL) {
    process.env.DATABASE_URL_UNPOOLED = process.env.DATABASE_URL
    delete process.env.DATABASE_URI
  }
  const payload = await getPayload({ config: await config })

  await upsertServiceOffering(payload, {
    slug: 'bachata-lady-style-in-person',
    kind: 'in_person_course',
    sortOrder: 10,
    titleEn: 'Bachata Lady Style — in-person course (Haifa)',
    titleAr: 'باتشاتا ليدي ستايل — دورة حضورية (حيفا)',
    audienceEligibility: 'female_only',
  })
  await upsertServiceOffering(payload, {
    slug: 'self-development',
    kind: 'self_development',
    sortOrder: 20,
    titleEn: 'Self development — introductory journey',
    titleAr: 'التنمية الذاتية — لقاء تعريفي',
    audienceEligibility: 'all',
  })

  const plr = [
    {
      slug: 'lady-style-single',
      sessionCount: 1,
      sortOrder: 10,
      titleEn: 'Lady Style — single lesson',
      titleAr: 'درس ليدي ستايل — درس واحد',
      audienceEligibility: 'female_only' as const,
    },
    {
      slug: 'lady-style-pack-5',
      sessionCount: 5,
      sortOrder: 20,
      titleEn: 'Lady Style — 5-lesson package',
      titleAr: 'رزمة 5 دروس — ليدي ستايل',
      audienceEligibility: 'female_only' as const,
    },
    {
      slug: 'lady-style-pack-10',
      sessionCount: 10,
      sortOrder: 30,
      titleEn: 'Lady Style — 10-lesson package',
      titleAr: 'رزمة 10 دروس — ليدي ستايل',
      audienceEligibility: 'female_only' as const,
    },
  ]
  for (const row of plr) {
    await upsertPlrOffering(payload, row)
  }

  await patchOnlineCourse(payload)
  console.log('[seed-registration-catalog] Done.')
  process.exit(0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})