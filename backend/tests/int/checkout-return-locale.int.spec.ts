// @vitest-environment node
import {
  checkoutPagePath,
  formatCheckoutReturnLocaleCookie,
  parseCheckoutReturnLocale,
  readCheckoutReturnLocaleFromCookie,
} from '@/lib/checkout-return-locale'
import { describe, expect, it } from 'vitest'

describe('checkout return locale cookie', () => {
  it('parses return locale strictly as ar or en', () => {
    expect(parseCheckoutReturnLocale('en')).toBe('en')
    expect(parseCheckoutReturnLocale('EN')).toBe('en')
    expect(parseCheckoutReturnLocale('ar')).toBe('ar')
    expect(parseCheckoutReturnLocale('https://evil.example')).toBe('ar')
    expect(parseCheckoutReturnLocale(undefined)).toBe('ar')
  })

  it('maps locale to checkout page path', () => {
    expect(checkoutPagePath('en')).toBe('/en/checkout.html')
    expect(checkoutPagePath('ar')).toBe('/checkout.html')
  })

  it('reads HttpOnly locale cookie from checkout session', () => {
    const cookie = formatCheckoutReturnLocaleCookie('en', { APP_ENV: 'test' })
    expect(cookie).toContain('seham_checkout_return_locale=en')
    expect(readCheckoutReturnLocaleFromCookie(cookie)).toBe('en')
    expect(
      readCheckoutReturnLocaleFromCookie(
        'other=1; seham_checkout_return_locale=ar; Path=/',
      ),
    ).toBe('ar')
  })
})

describe('Hyp hosted URL trust (frontend contract)', () => {
  function isTrustedHypCheckoutUrl(url: string): boolean {
    try {
      const u = new URL(url)
      if (u.protocol !== 'https:') return false
      if (u.hostname.toLowerCase() !== 'pay.hyp.co.il') return false
      const path = u.pathname.replace(/\/+$/, '') || '/'
      return path === '/p'
    } catch {
      return false
    }
  }

  it('accepts official Hyp Pay HTTPS host only', () => {
    expect(isTrustedHypCheckoutUrl('https://pay.hyp.co.il/p/?action=pay')).toBe(true)
    expect(isTrustedHypCheckoutUrl('https://pay.hyp.co.il/?Amount=50')).toBe(false)
    expect(isTrustedHypCheckoutUrl('http://pay.hyp.co.il/p/')).toBe(false)
    expect(isTrustedHypCheckoutUrl('https://evil.example/p/')).toBe(false)
    expect(isTrustedHypCheckoutUrl('not-a-url')).toBe(false)
  })
})