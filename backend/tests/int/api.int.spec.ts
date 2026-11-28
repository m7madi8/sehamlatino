import { getPayload, Payload } from 'payload'
import config from '@/payload.config'

import { describe, it, beforeAll, expect } from 'vitest'

let payload: Payload

describe('API', () => {
  beforeAll(async () => {
    const payloadConfig = await config
    payload = await getPayload({ config: payloadConfig })
  })

  it('initializes Payload with PostgreSQL', async () => {
    const migrations = await payload.find({
      collection: 'payload-migrations',
      limit: 1,
      overrideAccess: true,
    })
    expect(migrations).toBeDefined()
  })
})
