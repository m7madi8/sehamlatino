// @vitest-environment node
import { describe, expect, it, beforeEach } from 'vitest'

import { getAllowedOrigins, resetEnvCacheForTests } from '@/lib/env'
import { isOriginAllowed } from '@/lib/request-security'

describe('trusted origins', () => {
  beforeEach(() => {
    resetEnvCacheForTests()
  })

  it('includes FRONTEND_URL and TRUSTED_ORIGINS entries', () => {
    const prev = process.env.TRUSTED_ORIGINS
    process.env.TRUSTED_ORIGINS = 'https://www.sehamlatino.com'
    resetEnvCacheForTests()
    const origins = getAllowedOrigins()
    expect(origins).toContain(process.env.FRONTEND_URL?.replace(/\/$/, ''))
    expect(origins).toContain('https://www.sehamlatino.com')
    if (prev === undefined) delete process.env.TRUSTED_ORIGINS
    else process.env.TRUSTED_ORIGINS = prev
    resetEnvCacheForTests()
  })

  it('allows trusted Origin header in test environment with origin present', () => {
    delete process.env.TRUSTED_ORIGINS
    resetEnvCacheForTests()
    const frontend = process.env.FRONTEND_URL ?? 'http://localhost:3000'
    const req = new Request('http://localhost/api/academy/v1/auth/me', {
      headers: { origin: frontend },
    })
    expect(isOriginAllowed(req)).toBe(true)
  })

  it('rejects unknown Origin header when present', () => {
    delete process.env.TRUSTED_ORIGINS
    resetEnvCacheForTests()
    const req = new Request('http://localhost/api/academy/v1/auth/me', {
      headers: { origin: 'https://evil.example' },
    })
    expect(isOriginAllowed(req)).toBe(false)
  })
})