/** Read-only slug inventory for local registration catalog (no secrets). */
import '../../src/lib/load-env.ts'

import { isLocalDatabaseUrl, selectActiveDatabaseUrl, resolveDatabaseTargets } from '../../src/lib/database-connection.ts'
import {
  COURSES_COLLECTION,
  PRIVATE_LESSON_OFFERINGS_COLLECTION,
  SERVICE_OFFERINGS_COLLECTION,
} from '@/lib/constants'

const url = selectActiveDatabaseUrl(resolveDatabaseTargets(process.env), false)
if (!url || !isLocalDatabaseUrl(url)) throw new Error('Local DATABASE_URL required (.env.local → Docker)')

const configMod = await import('../../src/payload.config.ts')
const { getPayload } = await import('payload')
const payload = await getPayload({ config: await configMod.default })

const expected = {
  serviceOfferings: ['bachata-lady-style-in-person', 'self-development'],
  plr: ['lady-style-single', 'lady-style-pack-5', 'lady-style-pack-10'],
  course: ['bachata-lady-style'],
}

const svc = await payload.find({ collection: SERVICE_OFFERINGS_COLLECTION, limit: 100, overrideAccess: true })
const plr = await payload.find({ collection: PRIVATE_LESSON_OFFERINGS_COLLECTION, limit: 100, overrideAccess: true })
const courses = await payload.find({
  collection: COURSES_COLLECTION,
  where: { slug: { equals: 'bachata-lady-style' } },
  limit: 1,
  overrideAccess: true,
})
const course = courses.docs[0]
const lessons = course
  ? await payload.find({
      collection: 'lessons',
      where: { course: { equals: course.id } },
      limit: 50,
      sort: 'order',
      overrideAccess: true,
    })
  : null

const svcBachata = svc.docs.find((d) => d.slug === 'bachata-lady-style-in-person')

console.log(
  JSON.stringify(
    {
      database: new URL(url).pathname.replace(/^\//, ''),
      serviceOfferings: { count: svc.totalDocs, slugs: svc.docs.map((d) => d.slug).sort() },
      privateLessonOfferings: { count: plr.totalDocs, slugs: plr.docs.map((d) => d.slug).sort() },
      courseBachata: course
        ? {
            slug: course.slug,
            purchasable: course.purchasable,
            audienceEligibility: course.audienceEligibility,
            registrationPricingMode: course.registrationPricingMode,
          }
        : null,
      lessonsForBachata: lessons
        ? { count: lessons.totalDocs, slugs: lessons.docs.map((d) => d.slug).sort() }
        : null,
      registrationSlugWiring: {
        courseSlug: 'bachata-lady-style',
        serviceOfferingSlug: svcBachata?.slug ?? null,
        serviceOfferingMatchesCoursePrefix: Boolean(svcBachata?.slug?.startsWith('bachata-lady-style')),
      },
      expected,
    },
    null,
    2,
  ),
)
process.exit(0)