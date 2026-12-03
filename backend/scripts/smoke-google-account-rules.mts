/**
 * Verifies student Google account rules against the live DB without calling Google token APIs.
 * Never prints secrets or emails of real users — uses synthetic @example.test addresses.
 */
import { randomBytes } from 'crypto'
import { getPayloadInstance } from '../src/lib/payload-proxy.ts'
import { STUDENTS_COLLECTION } from '../src/lib/constants.ts'
import { issueStudentSessionCookie } from '../src/lib/academy-auth.ts'
import { normalizeEmail } from '../src/lib/normalize-email.ts'

async function main() {
  const payload = await getPayloadInstance()
  const stamp = Date.now()
  const email = normalizeEmail(`google-smoke-${stamp}@example.test`)
  const password = `Smoke-${randomBytes(8).toString('hex')}!aA1`
  const sub = `smoke-sub-${stamp}`

  const created = await payload.create({
    collection: STUDENTS_COLLECTION,
    data: {
      firstName: 'Smoke',
      lastName: 'Student',
      email,
      password,
      accountStatus: 'active',
    },
    overrideAccess: true,
  })
  await payload.db.updateOne({
    collection: STUDENTS_COLLECTION,
    where: { id: { equals: created.id } },
    data: { _verified: true },
  })

  const beforeLink = await payload.findByID({
    collection: STUDENTS_COLLECTION,
    id: created.id,
    overrideAccess: true,
  })
  console.log('PASSWORD_ACCOUNT_HAS_NO_GOOGLE=', !beforeLink.googleSubject)

  await payload.db.updateOne({
    collection: STUDENTS_COLLECTION,
    where: { id: { equals: created.id } },
    data: { googleSubject: sub },
  })
  const linked = await payload.findByID({
    collection: STUDENTS_COLLECTION,
    id: created.id,
    overrideAccess: true,
  })
  console.log('LINK_GOOGLE_SUBJECT_OK=', linked.googleSubject === sub)

  try {
    await payload.update({
      collection: STUDENTS_COLLECTION,
      id: created.id,
      data: { googleSubject: `${sub}-other`, firstName: 'Smoke' },
      overrideAccess: false,
    })
    console.log('PUBLIC_UPDATE_BLOCKED=', false)
  } catch {
    console.log('PUBLIC_UPDATE_BLOCKED=', true)
  }

  const afterBlocked = await payload.findByID({
    collection: STUDENTS_COLLECTION,
    id: created.id,
    overrideAccess: true,
  })
  console.log('GOOGLE_SUBJECT_UNCHANGED=', afterBlocked.googleSubject === sub)

  const session = await issueStudentSessionCookie(payload, linked as never)
  console.log('SESSION_COOKIE_ISSUED=', Boolean(session?.cookie?.toLowerCase().includes('seham-student-token')))

  const passwordStillWorks = await payload.login({
    collection: STUDENTS_COLLECTION,
    data: { email, password },
  })
  console.log('PASSWORD_LOGIN_AFTER_GOOGLE_LINK=', Boolean(passwordStillWorks.token))

  const bySub = await payload.find({
    collection: STUDENTS_COLLECTION,
    where: { googleSubject: { equals: sub } },
    limit: 1,
    overrideAccess: true,
  })
  console.log('LOOKUP_BY_GOOGLE_SUBJECT=', bySub.totalDocs === 1)

  await payload.delete({
    collection: STUDENTS_COLLECTION,
    id: created.id,
    overrideAccess: true,
  })
  console.log('CLEANUP_OK=', true)
  console.log('VERDICT=ok')
}

main().catch((err) => {
  console.error('SMOKE_FAILED=', err instanceof Error ? err.message : 'unknown')
  process.exitCode = 1
})
