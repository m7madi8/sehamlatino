import { getPayload } from 'payload'

import config from '../src/payload.config.js'

const email = process.env.ACADEMY_OS_LOGIN_EMAIL?.trim() || 'admin@seham.local'
const password = process.env.ACADEMY_OS_STAFF_PASSWORD?.trim() || 'sehamm'

const payload = await getPayload({ config })

const existing = await payload.find({
  collection: 'users',
  where: { email: { equals: email } },
  limit: 1,
  overrideAccess: true,
})

if (existing.docs.length > 0) {
  await payload.update({
    collection: 'users',
    id: existing.docs[0].id,
    data: { password, role: 'owner' },
    overrideAccess: true,
  })
  console.log(`updated ${email}`)
} else {
  await payload.create({
    collection: 'users',
    data: { email, password, role: 'owner', displayName: 'Seham' },
    overrideAccess: true,
  })
  console.log(`created ${email}`)
}

process.exit(0)
