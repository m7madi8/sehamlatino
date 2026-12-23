import { describe, expect, it, beforeEach } from 'vitest'

import { resetEnvCacheForTests } from '@/lib/env'
import { isOriginAllowed } from '@/lib/request-security'

describe('request origin (loopback dev)', () => {
  beforeEach(() => {
    process.env.APP_ENV = 'development'
    process.env.SERVER_URL = 'http://localhost:3000'
    process.env.FRONTEND_URL = 'http://localhost:3000'
    process.env.DATABASE_URL =
      process.env.DATABASE_URL ?? 'postgresql://seham:seham_dev_change_me@127.0.0.1:55432/seham_latino_test'
    process.env.PAYLOAD_SECRET =
      process.env.PAYLOAD_SECRET ?? 'test-only-secret-not-for-production-use-32chars-min'
    resetEnvCacheForTests()
  })

  it('accepts 127.0.0.1 Origin when localhost is configured', () => {
    const req = new Request('http://localhost:3000/api/academy/v1/auth/login', {
      method: 'POST',
      headers: { Origin: 'http://127.0.0.1:3000' },
    })
    expect(isOriginAllowed(req)).toBe(true)
  })
})