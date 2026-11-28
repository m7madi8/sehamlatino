import { getPayload } from 'payload'
import config from '../../src/payload.config.js'
import { loadE2eEnvIfPresent } from './e2e-env.js'

loadE2eEnvIfPresent()

export const testUser = {
  email: 'e2e-admin@example.test',
  password: 'SehamAdminTest2026!',
}

/**
 * Seeds a test user for e2e admin tests.
 */
export async function seedTestUser(): Promise<void> {
  loadE2eEnvIfPresent()
  const payload = await getPayload({ config })

  const existing = await payload.find({
    collection: 'users',
    where: { email: { equals: testUser.email } },
    limit: 1,
    overrideAccess: true,
  })

  if (existing.docs.length > 0) {
    await payload.update({
      collection: 'users',
      id: existing.docs[0].id,
      data: { password: testUser.password, role: 'owner' },
      overrideAccess: true,
    })
    return
  }

  await payload.create({
    collection: 'users',
    data: { ...testUser, role: 'owner' },
    overrideAccess: true,
  })
}

/**
 * Cleans up test user after tests
 */
export async function cleanupTestUser(): Promise<void> {
  loadE2eEnvIfPresent()
  const payload = await getPayload({ config })

  await payload.delete({
    collection: 'users',
    where: {
      email: {
        equals: testUser.email,
      },
    },
    overrideAccess: true,
  })
}
