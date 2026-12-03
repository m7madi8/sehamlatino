/**
 * Visual-QA fixtures for Academy OS. Writes only to an isolated database whose
 * name ends in `_test` or `_e2e`; refuses anything else.
 *
 * PowerShell:
 *   $env:DATABASE_URL="postgresql://…/seham_latino_test"; npx tsx tests/visual/seed-os-qa.mts
 *   $env:DATABASE_URL="postgresql://…/seham_latino_test"; npx tsx tests/visual/seed-os-qa.mts --cleanup
 */
import 'dotenv/config'

import { getPayload } from 'payload'

import config from '../../src/payload.config.ts'

const FIXTURE_DOMAIN = '@qa-fixture.example.test'

const dbUrl = process.env.DATABASE_URL ?? process.env.DATABASE_URI ?? ''
const dbName = dbUrl.split('/').pop()?.split('?')[0] ?? ''
if (!/_(test|e2e)$/.test(dbName)) {
  console.error(`Refusing to run: database "${dbName || '(unset)'}" is not an isolated test database.`)
  process.exit(1)
}

const STUDENTS = [
  { firstName: 'سارة', lastName: 'خليل', email: `sara${FIXTURE_DOMAIN}`, preferredLanguage: 'ar' as const },
  { firstName: 'Lina', lastName: 'Haddad', email: `lina${FIXTURE_DOMAIN}`, preferredLanguage: 'en' as const },
  { firstName: 'ريم', lastName: 'منصور', email: `reem${FIXTURE_DOMAIN}`, preferredLanguage: 'ar' as const },
]

async function main(): Promise<void> {
  const payload = await getPayload({ config })
  const cleanup = process.argv.includes('--cleanup')

  const existing = await payload.find({
    collection: 'students',
    where: { email: { like: FIXTURE_DOMAIN } },
    limit: 100,
    depth: 0,
    overrideAccess: true,
  })
  const ids = existing.docs.map((s) => s.id)
  if (ids.length) {
    await payload.delete({ collection: 'lesson-progress', where: { student: { in: ids } }, overrideAccess: true })
    await payload.delete({ collection: 'enrollments', where: { student: { in: ids } }, overrideAccess: true })
    await payload.delete({ collection: 'students', where: { id: { in: ids } }, overrideAccess: true })
  }
  if (cleanup) {
    console.log(`Removed ${ids.length} QA fixture students and their access/progress.`)
    process.exit(0)
  }

  const owner = (
    await payload.find({
      collection: 'users',
      where: { role: { equals: 'owner' } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
  ).docs[0]
  if (!owner) throw new Error('No owner account in the test database.')
  const actor = { ...owner, collection: 'users' as const }

  const course = (
    await payload.find({ collection: 'courses', limit: 1, sort: 'sortOrder', depth: 0, overrideAccess: true })
  ).docs[0]
  if (!course) throw new Error('No course in the test database; run seed:catalog against it first.')
  const lessons = (
    await payload.find({
      collection: 'lessons',
      where: { course: { equals: course.id } },
      sort: 'sortOrder',
      limit: 4,
      depth: 0,
      overrideAccess: true,
    })
  ).docs

  const created = []
  for (const s of STUDENTS) {
    created.push(
      await payload.create({
        collection: 'students',
        data: { ...s, password: `QaFixture-${Math.random().toString(36).slice(2)}A1!`, accountStatus: 'active' },
        overrideAccess: true,
      }),
    )
  }

  const now = Date.now()
  const day = 24 * 60 * 60 * 1000
  await payload.create({
    collection: 'enrollments',
    data: { student: created[0]!.id, course: course.id, source: 'manual', status: 'active', startsAt: new Date(now - 20 * day).toISOString() },
    user: actor,
    overrideAccess: true,
  })
  await payload.create({
    collection: 'enrollments',
    data: {
      student: created[1]!.id,
      course: course.id,
      source: 'manual',
      status: 'active',
      startsAt: new Date(now - 5 * day).toISOString(),
      expiresAt: new Date(now + 85 * day).toISOString(),
    },
    user: actor,
    overrideAccess: true,
  })

  for (const [index, lesson] of lessons.entries()) {
    const completed = index < 2
    await payload.create({
      collection: 'lesson-progress',
      data: {
        student: created[0]!.id,
        course: course.id,
        lesson: lesson.id,
        videoRevision: 'qa-fixture',
        lastPositionSeconds: completed ? 600 : 140,
        furthestPositionSeconds: completed ? 600 : 140,
        watchedSeconds: completed ? 600 : 140,
        completionStatus: completed ? 'completed' : 'in_progress',
        firstStartedAt: new Date(now - (10 - index) * day).toISOString(),
        lastWatchedAt: new Date(now - (3 - Math.min(index, 3)) * day).toISOString(),
        ...(completed ? { completedAt: new Date(now - (8 - index) * day).toISOString() } : {}),
      },
      overrideAccess: true,
    })
  }

  console.log(`Seeded ${created.length} QA students, 2 manual access grants and ${lessons.length} progress rows into ${dbName}.`)
  process.exit(0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
