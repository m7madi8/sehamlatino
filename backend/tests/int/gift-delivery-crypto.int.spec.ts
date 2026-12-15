// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'

import { giftDeliveryTemplate } from '@/email/templates/gift-delivery'
import { giftPurchaseConfirmationTemplate } from '@/email/templates/gift-purchase-confirmation'
import { decryptGiftCode, decryptGiftPageToken, encryptGiftCode, encryptGiftPageToken } from '@/lib/gift-code-cipher'
import { generateGiftReference, generateGiftRedemptionCode } from '@/lib/gift-code'
import {
  formatClearGiftRedeemSessionCookie,
  formatGiftRedeemSessionCookie,
  readGiftRedeemSessionFromHeaders,
  signGiftRedeemSession,
  verifyGiftRedeemSession,
} from '@/lib/gift-redeem-session'
import { generateGiftPageToken, hashGiftPageToken, isWellFormedGiftPageToken } from '@/lib/gift-token'
import { resetEnvCacheForTests } from '@/lib/env'
import { sanitizeOAuthContinuePath } from '@/lib/oauth-continue'
import { validateGiftCheckoutInput } from '@/services/gift-checkout'
import { isWhatsAppGiftConfigured, sendGiftWhatsAppTemplate } from '@/services/whatsapp-cloud'

const envSnapshot = { ...process.env }

afterEach(() => {
  process.env = { ...envSnapshot }
  resetEnvCacheForTests()
  vi.restoreAllMocks()
})

describe('gift page token', () => {
  it('generates url-safe 32-byte tokens whose hash is stable and not the token', () => {
    const a = generateGiftPageToken()
    const b = generateGiftPageToken()
    expect(a.plain).not.toBe(b.plain)
    expect(isWellFormedGiftPageToken(a.plain)).toBe(true)
    expect(a.hash).toBe(hashGiftPageToken(a.plain))
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/)
    expect(a.hash).not.toContain(a.plain)
  })

  it('rejects malformed tokens (traversal, wrong length, wrong charset)', () => {
    expect(isWellFormedGiftPageToken('../../etc/passwd')).toBe(false)
    expect(isWellFormedGiftPageToken('a'.repeat(42))).toBe(false)
    expect(isWellFormedGiftPageToken(`${'a'.repeat(42)}!`)).toBe(false)
    expect(isWellFormedGiftPageToken(undefined)).toBe(false)
  })
})

describe('gift code cipher (AES-256-GCM)', () => {
  it('round-trips and uses a fresh IV each time', () => {
    const { plain } = generateGiftRedemptionCode()
    const c1 = encryptGiftCode(plain)
    const c2 = encryptGiftCode(plain)
    expect(c1).not.toBe(c2)
    expect(c1).not.toContain(plain)
    expect(decryptGiftCode(c1)).toBe(plain)
    expect(decryptGiftCode(c2)).toBe(plain)
  })

  it('returns null for tampered, truncated, or cross-purpose ciphertext', () => {
    const cipher = encryptGiftCode('SEHAM-ABCDE-FGHJK')
    const parts = cipher.split('.')
    const tampered = [parts[0], parts[1], parts[2], Buffer.from('xxxx').toString('base64url')].join('.')
    expect(decryptGiftCode(tampered)).toBeNull()
    expect(decryptGiftCode('v1.only.three')).toBeNull()
    expect(decryptGiftCode(null)).toBeNull()
    // Purpose is bound via AAD: a code envelope must not decrypt as a page token.
    expect(decryptGiftPageToken(cipher)).toBeNull()
    expect(decryptGiftPageToken(encryptGiftPageToken('tok'))).toBe('tok')
  })

  it('honours an explicit GIFT_CODE_ENCRYPTION_KEY and rejects malformed keys', () => {
    process.env.GIFT_CODE_ENCRYPTION_KEY = 'ab'.repeat(32)
    resetEnvCacheForTests()
    const cipher = encryptGiftCode('SEHAM-KEY-TEST1')
    expect(decryptGiftCode(cipher)).toBe('SEHAM-KEY-TEST1')

    // Same envelope is unreadable under a different key.
    process.env.GIFT_CODE_ENCRYPTION_KEY = 'cd'.repeat(32)
    resetEnvCacheForTests()
    expect(decryptGiftCode(cipher)).toBeNull()

    process.env.GIFT_CODE_ENCRYPTION_KEY = 'not-hex'
    resetEnvCacheForTests()
    expect(() => encryptGiftCode('x')).toThrow(/GIFT_CODE_ENCRYPTION_KEY/)
  })
})

describe('gift references', () => {
  it('formats GF-XXXX-XXXX', () => {
    expect(generateGiftReference()).toMatch(/^GF-[A-Z2-9]{4}-[A-Z2-9]{4}$/)
  })
})

describe('gift redeem session cookie', () => {
  it('verifies a signed session and rejects tampering and expiry', () => {
    const signed = signGiftRedeemSession({ voucherId: 42, tokenHash: 'abc123' })
    expect(verifyGiftRedeemSession(signed)).toMatchObject({ vid: 42, th: 'abc123' })

    const [body, sig] = signed.split('.') as [string, string]
    const forged = Buffer.from(JSON.stringify({ v: 1, vid: 43, th: 'abc123', exp: 9_999_999_999 })).toString(
      'base64url',
    )
    expect(verifyGiftRedeemSession(`${forged}.${sig}`)).toBeNull()
    expect(verifyGiftRedeemSession(`${body}.${sig}x`)).toBeNull()
    expect(verifyGiftRedeemSession(signed, Date.now() + 31 * 60 * 1000)).toBeNull()
    expect(verifyGiftRedeemSession(undefined)).toBeNull()
  })

  it('is HttpOnly, SameSite=Lax, path-scoped and carries no code', () => {
    const signed = signGiftRedeemSession({ voucherId: 7, tokenHash: 'h' })
    const set = formatGiftRedeemSessionCookie(signed)
    expect(set).toContain('HttpOnly')
    expect(set).toContain('SameSite=Lax')
    expect(set).toContain('Path=/api/academy/v1/me/gifts')
    expect(set).not.toMatch(/SEHAM-/)
    expect(formatClearGiftRedeemSessionCookie()).toContain('Max-Age=0')

    const headers = new Headers({ cookie: `other=1; seham-gift-redeem=${signed}` })
    expect(readGiftRedeemSessionFromHeaders(headers)?.vid).toBe(7)
  })
})

describe('gift checkout input validation', () => {
  const student = { firstName: 'Dana', lastName: 'Buyer', email: 'dana@example.test' }
  const base = {
    recipientName: '  Mira  ',
    recipientWhatsAppCountryCode: '+972',
    recipientWhatsAppNationalNumber: '50 123 4567',
  }

  it('normalises phone, email, and sender fallback', () => {
    const v = validateGiftCheckoutInput({ ...base, recipientEmail: ' Mira@Example.TEST ', giftMessage: ' Hi ' }, student)
    expect(v.recipientName).toBe('Mira')
    expect(v.recipientWhatsappE164).toBe('+972501234567')
    expect(v.recipientEmail).toBe('mira@example.test')
    expect(v.message).toBe('Hi')
    expect(v.senderName).toBe('Dana Buyer')
  })

  it('rejects missing name, bad phone, bad email, and oversize message', () => {
    expect(() => validateGiftCheckoutInput({ ...base, recipientName: '   ' }, student)).toThrow(/name/i)
    expect(() =>
      validateGiftCheckoutInput({ ...base, recipientWhatsAppNationalNumber: 'abc' }, student),
    ).toThrow(/WhatsApp/)
    expect(() => validateGiftCheckoutInput({ ...base, recipientEmail: 'nope' }, student)).toThrow(/email/i)
    expect(() => validateGiftCheckoutInput({ ...base, giftMessage: 'x'.repeat(501) }, student)).toThrow(/500/)
  })
})

describe('WhatsApp Cloud gift template', () => {
  it('reports not_configured without throwing when env is missing', async () => {
    delete process.env.WHATSAPP_ACCESS_TOKEN
    delete process.env.WHATSAPP_PHONE_NUMBER_ID
    delete process.env.WHATSAPP_GIFT_TEMPLATE_NAME
    resetEnvCacheForTests()
    expect(isWhatsAppGiftConfigured()).toBe(false)
    const result = await sendGiftWhatsAppTemplate({
      toE164: '+972501234567',
      recipientName: 'Mira',
      senderName: 'Dana',
      giftUrl: 'https://example.test/gift/x',
    })
    expect(result).toEqual({ status: 'not_configured' })
  })

  it('posts a body-parameter template and never leaks the token in failures', async () => {
    process.env.WHATSAPP_ACCESS_TOKEN = 'EAAG-secret-token'
    process.env.WHATSAPP_PHONE_NUMBER_ID = '1234567890'
    process.env.WHATSAPP_GIFT_TEMPLATE_NAME = 'seham_gift_delivery'
    resetEnvCacheForTests()
    expect(isWhatsAppGiftConfigured()).toBe(true)

    const calls: { url: string; init: RequestInit }[] = []
    const ok = await sendGiftWhatsAppTemplate(
      { toE164: '+972501234567', recipientName: 'Mira\nX', senderName: 'Dana', giftUrl: 'https://example.test/gift/abc' },
      {
        fetchFn: async (url, init) => {
          calls.push({ url, init })
          return new Response(JSON.stringify({ messages: [{ id: 'wamid.1' }] }), { status: 200 })
        },
      },
    )
    expect(ok).toEqual({ status: 'sent', messageId: 'wamid.1' })
    expect(calls[0]!.url).toContain('/1234567890/messages')
    const sent = JSON.parse(String(calls[0]!.init.body)) as {
      to: string
      template: { name: string; components: { parameters: { text: string }[] }[] }
    }
    expect(sent.to).toBe('972501234567')
    expect(sent.template.name).toBe('seham_gift_delivery')
    expect(sent.template.components[0]!.parameters.map((p) => p.text)).toEqual([
      'Mira X',
      'Dana',
      'https://example.test/gift/abc',
    ])

    const failed = await sendGiftWhatsAppTemplate(
      { toE164: '+972501234567', recipientName: 'Mira', senderName: 'Dana', giftUrl: 'https://example.test/gift/abc' },
      {
        fetchFn: async () =>
          new Response(JSON.stringify({ error: { message: 'Bad token EAAG-secret-token' } }), { status: 401 }),
      },
    )
    expect(failed.status).toBe('failed')
    expect(JSON.stringify(failed)).not.toContain('EAAG-secret-token')
  })
})

describe('gift email templates & oauth continue', () => {
  it('delivery email links to the gift page and never contains a redemption code', () => {
    const url = 'https://www.sehamlatino.co/gift/abc'
    const email = giftDeliveryTemplate(
      'en',
      { recipientName: 'Mira', senderName: 'Dana', giftUrl: url, giftMessage: '<b>hi</b>' },
      ['https://www.sehamlatino.co'],
    )
    expect(email.html).toContain(url)
    expect(email.html).not.toContain('<b>hi</b>')
    expect(email.html).not.toMatch(/SEHAM-[A-Z0-9]{5}-/)

    const offSite = giftDeliveryTemplate('en', { giftUrl: 'https://evil.example/x' }, ['https://www.sehamlatino.co'])
    expect(offSite.html).not.toContain('evil.example')
  })

  it('purchase confirmation never includes link or code', () => {
    const email = giftPurchaseConfirmationTemplate('en', {
      customerName: 'Dana',
      recipientName: 'Mira',
      giftTitle: 'Online course gift',
      orderReference: 'SL-1',
      giftReference: 'GF-AAAA-BBBB',
      deliveredViaWhatsApp: true,
    })
    expect(email.html).toContain('GF-AAAA-BBBB')
    expect(email.html).not.toContain('/gift/')
  })

  it('allows only well-formed /gift/<token> and redeem pages as oauth continue targets', () => {
    const token = 'a'.repeat(43)
    expect(sanitizeOAuthContinuePath(`/gift/${token}`)).toBe(`/gift/${token}`)
    expect(sanitizeOAuthContinuePath('/redeem-gift.html')).toBe('/redeem-gift.html')
    expect(sanitizeOAuthContinuePath('/en/redeem-gift.html')).toBe('/en/redeem-gift.html')
    expect(sanitizeOAuthContinuePath('/gift/../admin')).toBeNull()
    expect(sanitizeOAuthContinuePath('/gift/short')).toBeNull()
    expect(sanitizeOAuthContinuePath(`/gift/${token}/extra`)).toBeNull()
    expect(sanitizeOAuthContinuePath('/gift/')).toBeNull()
  })
})
