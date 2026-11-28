/**
 * Idempotent catalog import from approved static site copy (Phase 04).
 * Run: npm run seed:catalog
 * Does not overwrite existing course/lesson records (skips when slug exists).
 */
import 'dotenv/config'

import config from '../src/payload.config.ts'
import { getPayload } from 'payload'

const BACHATA_SLUG = 'bachata-lady-style'

const LESSONS_EN: { sortOrder: number; title: string; description?: string }[] = [
  { sortOrder: 1, title: 'Build your foundation', description: 'Basic steps, rhythm and presence.' },
  { sortOrder: 2, title: 'Shoulders, hands, fingers and styling' },
  { sortOrder: 3, title: 'Connect your movement', description: 'Combine hand movement with basic steps.' },
  { sortOrder: 4, title: 'Discover your hip movement', description: 'Hip technique and feminine expression.' },
  { sortOrder: 5, title: 'Footwork', description: 'Coordination and musicality.' },
  { sortOrder: 6, title: 'Return to the roots', description: 'Dominican bachata and step variations.' },
  { sortOrder: 7, title: 'Upper and lower body coordination', description: 'Connect and disconnect.' },
  { sortOrder: 8, title: 'Body waves and expression' },
  { sortOrder: 9, title: 'Combine movements and create a dance' },
  {
    sortOrder: 10,
    title: 'The heart of the course: move through life differently',
    description: 'An empowerment and self-discovery session.',
  },
]

const LESSONS_AR: { sortOrder: number; title: string; description?: string }[] = [
  { sortOrder: 1, title: 'ابني أساسك', description: 'الخطوات الأساسية، الإيقاع والحضور.' },
  { sortOrder: 2, title: 'تقنيات حركة الأكتاف، اليدين، الأصابع والستايل' },
  { sortOrder: 3, title: 'اربطي الحركة', description: 'دمج اليدين مع الخطوات الأساسية.' },
  { sortOrder: 4, title: 'تعرّفي على حركة خصرك', description: 'تقنيات حركة الخصر والتعبير الأنثوي.' },
  { sortOrder: 5, title: 'Footwork', description: 'التنسيق والموسيقية.' },
  { sortOrder: 6, title: 'ارجعي للجذور', description: 'الباتشاتا الدومينيكانية، وتنوعات الخطوات.' },
  { sortOrder: 7, title: 'التنسيق بين الجزء العلوي والسفلي من الجسم', description: 'connect & disconnect.' },
  { sortOrder: 8, title: 'الموجات، والتعبير من خلال الجسد' },
  { sortOrder: 9, title: 'دمج حركات وخلق رقصة جديدة' },
  { sortOrder: 10, title: 'جوهرة الكورس — تحركي بالحياة بطريقة مختلفة', description: 'جلسة تمكين واكتشاف للذات.' },
]

async function main() {
  const payload = await getPayload({ config: await config })

  const existing = await payload.find({
    collection: 'courses',
    where: { slug: { equals: BACHATA_SLUG } },
    limit: 1,
    overrideAccess: true,
  })

  if (existing.docs[0]) {
    console.log(`[seed] Course "${BACHATA_SLUG}" already exists — skipping (no overwrite).`)
  } else {
    const course = await payload.create({
      collection: 'courses',
      locale: 'ar',
      data: {
        slug: BACHATA_SLUG,
        title: 'باتشاتا ليدي ستايل',
        subtitle: 'باتشاتا ليدي ستايل للمبتدئات — كورس أونلاين',
        shortDescription: 'رحلتك مع الباتشاتا بتبدأ من جسمك… لكنها ما بتنتهي عند الرقص.',
        description:
          'كورس أونلاين للمرأة التي تريد تعلم الباتشاتا — من الأساسيات إلى التعبير والثقة. 10 دروس مسجّلة، سنة وصول من التسجيل.',
        level: 'beginner',
        courseType: 'online_program',
        instructor: 'Seham Latino',
        status: 'published',
        visibility: 'public',
        purchasable: false,
        featured: true,
        sortOrder: 10,
        pricing: [
          { currency: 'ILS', amountMinor: 33500, enabled: true, acceptedForPayment: false },
          { currency: 'USD', amountMinor: 11000, enabled: true, acceptedForPayment: false },
          { currency: 'EUR', amountMinor: 9500, enabled: true, acceptedForPayment: false },
        ],
        accessDuration: { kind: 'calendar_months', value: 12 },
      },
      overrideAccess: true,
    })

    await payload.update({
      collection: 'courses',
      id: course.id,
      locale: 'en',
      data: {
        title: 'Bachata Lady Style',
        subtitle: 'Online beginners program',
        shortDescription: 'Your bachata journey begins with your body. It does not end with dance.',
        description:
          'A home course for women who want to learn bachata — technique, body awareness and expression across 10 recorded sessions. 12 calendar months of access from enrollment.',
      },
      overrideAccess: true,
    })

    for (let i = 0; i < LESSONS_AR.length; i++) {
      const ar = LESSONS_AR[i]
      const en = LESSONS_EN[i]
      const lesson = await payload.create({
        collection: 'lessons',
        locale: 'ar',
        data: {
          course: course.id,
          title: ar.title,
          description: ar.description,
          sortOrder: ar.sortOrder,
          status: 'published',
          previewAllowed: false,
          videoProvider: 'unconfigured',
          videoConfigured: false,
        },
        overrideAccess: true,
      })

      await payload.update({
        collection: 'lessons',
        id: lesson.id,
        locale: 'en',
        data: { title: en.title, description: en.description },
        overrideAccess: true,
      })
    }

    console.log(`[seed] Created "${BACHATA_SLUG}" with ${LESSONS_AR.length} lessons (no Bunny video IDs).`)
  }

  const comingSoon = [
    {
      slug: 'esa-mujer-combination',
      titleAr: 'Esa Mujer Combination',
      titleEn: 'Esa Mujer Combination',
      level: 'advanced' as const,
    },
    {
      slug: 'son-de-amores-combination',
      titleAr: 'Son de Amores Combination',
      titleEn: 'Son de Amores Combination',
      level: 'advanced' as const,
    },
  ]

  for (const entry of comingSoon) {
    const found = await payload.find({
      collection: 'courses',
      where: { slug: { equals: entry.slug } },
      limit: 1,
      overrideAccess: true,
    })
    if (found.docs[0]) {
      console.log(`[seed] Course "${entry.slug}" already exists — skipping.`)
      continue
    }

    const course = await payload.create({
      collection: 'courses',
      locale: 'ar',
      data: {
        slug: entry.slug,
        title: entry.titleAr,
        shortDescription: 'قريباً في أكاديمية سهام لاتينو.',
        level: entry.level,
        courseType: 'combination',
        status: 'coming_soon',
        visibility: 'public',
        purchasable: false,
        featured: false,
        sortOrder: entry.slug.startsWith('esa') ? 20 : 30,
        pricing: [],
        accessDuration: { kind: 'calendar_months', value: 12 },
      },
      overrideAccess: true,
    })

    await payload.update({
      collection: 'courses',
      id: course.id,
      locale: 'en',
      data: {
        title: entry.titleEn,
        shortDescription: 'Coming soon to the Seham Latino Academy.',
      },
      overrideAccess: true,
    })

    console.log(`[seed] Created coming-soon course "${entry.slug}".`)
  }

  const settings = await payload.findGlobal({ slug: 'academy-settings', overrideAccess: true })
  if (!settings?.academyName) {
    await payload.updateGlobal({
      slug: 'academy-settings',
      data: { academyName: 'Seham Latino' },
      overrideAccess: true,
    })
  }

  console.log('[seed] Catalog import finished.')
  process.exit(0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})