import { NextRequest } from 'next/server'

import { describe, expect, it } from 'vitest'

import { middleware, shouldSkipLoopbackCanonicalRedirect } from '@/middleware'

describe('loopback canonical redirect (dev/test)', () => {
  it('skips API routes on 127.0.0.1', () => {
    expect(shouldSkipLoopbackCanonicalRedirect('/api/health')).toBe(true)
    expect(shouldSkipLoopbackCanonicalRedirect('/api/academy/v1/auth/register')).toBe(true)
    expect(shouldSkipLoopbackCanonicalRedirect('/checkout.html')).toBe(false)
  })

  it('does not redirect /api/health from 127.0.0.1 when APP_ENV=test', () => {
    const prev = process.env.APP_ENV
    process.env.APP_ENV = 'test'
    try {
      const request = new NextRequest(new URL('http://127.0.0.1:3199/api/health'), {
        headers: { host: '127.0.0.1:3199' },
      })
      const response = middleware(request)
      expect(response.status).not.toBe(307)
    } finally {
      process.env.APP_ENV = prev
    }
  })

  it('still redirects marketing HTML from 127.0.0.1 when APP_ENV=test', () => {
    const prev = process.env.APP_ENV
    process.env.APP_ENV = 'test'
    try {
      const request = new NextRequest(new URL('http://127.0.0.1:3200/checkout.html'), {
        headers: { host: '127.0.0.1:3200' },
      })
      const response = middleware(request)
      expect(response.status).toBe(307)
      expect(response.headers.get('location')).toContain('localhost')
    } finally {
      process.env.APP_ENV = prev
    }
  })
})