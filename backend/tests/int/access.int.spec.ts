import config from '@/payload.config'
import { getPayload, type Payload } from 'payload'

import { describe, it, beforeAll, expect } from 'vitest'

let payload: Payload

describe('Collection access (REST policy)', () => {
  beforeAll(async () => {
    const payloadConfig = await config
    payload = await getPayload({ config: payloadConfig })
  })

  it('denies unauthenticated user listing via Local API when access is enforced', async () => {
    await expect(
      payload.find({
        collection: 'users',
        limit: 1,
        overrideAccess: false,
        user: undefined,
      }),
    ).rejects.toThrow()
  })

  it('allows authenticated operations with overrideAccess for server jobs only', async () => {
    const users = await payload.find({
      collection: 'users',
      limit: 1,
      overrideAccess: true,
    })
    expect(users).toBeDefined()
  })
})