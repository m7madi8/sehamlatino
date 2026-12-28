import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it } from 'vitest'

import { loopbackCanonicalRedirect } from '@/middleware'

describe('loopbackCanonicalRedirect', () => {
  const prev = { appEnv: process.env.APP_ENV, playwright: process.env.PLAYWRIGHT_TEST }

  afterEach(() => {
    process.env.APP_ENV = prev.appEnv
    process.env.PLAYWRIGHT_TEST = prev.playwright
  })

  it('does not redirect in production (APP_ENV=production)', () => {
    process.env.APP_ENV = 'production'
    process.env.PLAYWRIGHT_TEST = '1'
    const req = new NextRequest('http://127.0.0.1:3199/contact.html')
    expect(loopbackCanonicalRedirect(req)).toBeNull()
  })

  it('does not redirect when PLAYWRIGHT_TEST=1 in test env', () => {
    process.env.APP_ENV = 'test'
    process.env.PLAYWRIGHT_TEST = '1'
    const req = new NextRequest('http://127.0.0.1:3199/contact.html')
    expect(loopbackCanonicalRedirect(req)).toBeNull()
  })

  it('redirects 127.0.0.1 to localhost in test without PLAYWRIGHT_TEST', () => {
    process.env.APP_ENV = 'test'
    delete process.env.PLAYWRIGHT_TEST
    const req = new NextRequest('http://127.0.0.1:3199/contact.html', {
      headers: { host: '127.0.0.1:3199' },
    })
    const res = loopbackCanonicalRedirect(req)
    expect(res?.status).toBe(307)
    expect(res?.headers.get('location')).toContain('localhost:3199')
  })
})