import { describe, expect, it } from 'vitest'

import { resolveOAuthLandingPath, sanitizeOAuthContinuePath } from '@/lib/oauth-continue'

describe('OAuth continue path sanitization', () => {
  it('allows approved academy destinations', () => {
    expect(sanitizeOAuthContinuePath('/checkout.html')).toBe('/checkout.html')
    expect(sanitizeOAuthContinuePath('/en/checkout.html')).toBe('/en/checkout.html')
    expect(sanitizeOAuthContinuePath('/library.html')).toBe('/library.html')
    expect(sanitizeOAuthContinuePath('account.html')).toBe('/account.html')
  })

  it('rejects open redirects and traversal', () => {
    expect(sanitizeOAuthContinuePath('https://evil.example/phish')).toBeNull()
    expect(sanitizeOAuthContinuePath('//evil.example')).toBeNull()
    expect(sanitizeOAuthContinuePath('/../etc/passwd')).toBeNull()
    expect(sanitizeOAuthContinuePath('/admin')).toBeNull()
    expect(sanitizeOAuthContinuePath('/checkout.html?next=https://evil.example')).toBe(
      '/checkout.html',
    )
  })

  it('falls back safely when continue path is missing or unsafe', () => {
    expect(resolveOAuthLandingPath(null)).toBe('/account.html')
    expect(resolveOAuthLandingPath('https://evil.example')).toBe('/account.html')
    expect(resolveOAuthLandingPath(null, true)).toBe('/en/account.html')
  })
})
