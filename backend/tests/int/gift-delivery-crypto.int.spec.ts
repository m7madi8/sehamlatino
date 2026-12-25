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
import { whatsappRetryDelayMs, whatsappRetryIsDue } from '@/services/gift-notifications'
import { isWhatsAppGiftConfigured, sendGiftWhatsAppTemplate } from '@/services/whatsapp-cloud'
import { resolveLandingState } from '@/services/gift-landing'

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

describe('gift landing state', () => {
  it('keeps a pending unpaid voucher unavailable with a distinct state', () => {
    expect(resolveLandingState({ status: 'pending_payment', expires_at: null } as never)).toBe('unpaid')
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
  const account = { firstName: 'Account', lastName: 'Student', email: 'account@example.test' }
  const sender = {
    senderName: 'Dana Buyer',
    senderEmail: 'Dana.Buyer@Example.TEST',
    senderWhatsAppCountryCode: '+972',
    senderWhatsAppNationalNumber: '52 530 0000',
  }

  it('keeps explicit sender data and only the chosen channel', () => {
    const whatsapp = validateGiftCheckoutInput(
      {
        ...sender,
        deliveryChannel: 'whatsapp',
        recipientName: '  Mira  ',
        recipientWhatsAppCountryCode: '+972',
        recipientWhatsAppNationalNumber: '52 530 0001',
        recipientEmail: 'ignored@example.test',
        giftMessage: ' Hi ',
      },
      account,
    )
    expect(whatsapp.senderName).toBe('Dana Buyer')
    expect(whatsapp.senderEmail).toBe('dana.buyer@example.test')
    expect(whatsapp.senderPhoneE164).toBe('+972525300000')
    expect(whatsapp.recipientWhatsappE164).toBe('+972525300001')
    expect(whatsapp.recipientEmail).toBeNull()
    expect(whatsapp.message).toBe('Hi')
    expect(whatsapp.senderEmail).not.toBe(account.email)

    const email = validateGiftCheckoutInput({
      ...sender,
      deliveryChannel: 'email',
      recipientName: 'Mira',
      recipientEmail: ' Mira@Example.TEST ',
      recipientWhatsAppCountryCode: '+972',
      recipientWhatsAppNationalNumber: '525300001',
    })
    expect(email.recipientEmail).toBe('mira@example.test')
    expect(email.recipientWhatsappE164).toBeNull()

    const leadingZero = validateGiftCheckoutInput({
      ...sender,
      senderWhatsAppNationalNumber: '0525300000',
      deliveryChannel: 'email',
      recipientName: 'Mira',
      recipientEmail: 'mira@example.test',
    })
    expect(leadingZero.senderPhoneE164).toBe('+972525300000')
  })

  it('rejects a missing channel, incomplete channel data, and an oversize greeting', () => {
    expect(() =>
      validateGiftCheckoutInput({
        ...sender,
        deliveryChannel: 'email',
        recipientName: 'Mira',
      }),
    ).toThrow(/email/i)
    expect(() =>
      validateGiftCheckoutInput({
        ...sender,
        deliveryChannel: 'whatsapp',
        recipientName: 'Mira',
        recipientWhatsAppNationalNumber: 'abc',
      }),
    ).toThrow(/phone/i)
    expect(() =>
      validateGiftCheckoutInput({
        ...sender,
        senderName: '   ',
        deliveryChannel: 'email',
        recipientName: 'Mira',
        recipientEmail: 'mira@example.test',
      }),
    ).toThrow(/name/i)
    expect(() =>
      validateGiftCheckoutInput({
        ...sender,
        deliveryChannel: 'whatsapp',
        recipientName: 'Mira',
        recipientWhatsAppCountryCode: '+972',
        recipientWhatsAppNationalNumber: '525300001',
        giftMessage: 'x'.repeat(501),
      }),
    ).toThrow(/500/)
  })
})

describe('WhatsApp retry schedule', () => {
  it('backs off and never retries a sent or exhausted gift', () => {
    expect(whatsappRetryDelayMs(0)).toBe(60_000)
    expect(whatsappRetryDelayMs(1)).toBe(120_000)
    expect(whatsappRetryDelayMs(2)).toBe(240_000)
    const now = Date.parse('2026-12-17T12:00:00.000Z')
    expect(
      whatsappRetryIsDue({
        status: 'failed',
        attemptCount: 1,
        nextAttemptAt: '2026-12-17T11:59:00.000Z',
        now,
      }),
    ).toBe(true)
    expect(
      whatsappRetryIsDue({
        status: 'sent',
        attemptCount: 1,
        nextAttemptAt: '2026-12-17T11:00:00.000Z',
        now,
      }),
    ).toBe(false)
    expect(
      whatsappRetryIsDue({
        status: 'failed',
        attemptCount: 5,
        nextAttemptAt: '2026-12-17T11:00:00.000Z',
        now,
      }),
    ).toBe(false)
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

    calls.length = 0
    await sendGiftWhatsAppTemplate(
      {
        toE164: '+972501234567',
        recipientName: 'Mira',
        senderName: 'Dana',
        giftUrl: 'https://example.test/gift/abc',
        giftMessage: 'كل سنة وإنت بخير',
      },
      {
        fetchFn: async (url, init) => {
          calls.push({ url, init })
          return new Response(JSON.stringify({ messages: [{ id: 'wamid.2' }] }), { status: 200 })
        },
      },
    )
    const withoutSlot = JSON.parse(String(calls[0]!.init.body)) as {
      template: { components: { parameters: { text: string }[] }[] }
    }
    expect(withoutSlot.template.components[0]!.parameters.map((p) => p.text)).toEqual([
      'Mira',
      'Dana',
      'https://example.test/gift/abc',
    ])

    process.env.WHATSAPP_GIFT_TEMPLATE_INCLUDES_MESSAGE = 'true'
    resetEnvCacheForTests()
    calls.length = 0
    await sendGiftWhatsAppTemplate(
      {
        toE164: '+972501234567',
        recipientName: 'Mira',
        senderName: 'Dana',
        giftUrl: 'https://example.test/gift/abc',
        giftMessage: 'كل سنة وإنت بخير',
      },
      {
        fetchFn: async (url, init) => {
          calls.push({ url, init })
          return new Response(JSON.stringify({ messages: [{ id: 'wamid.3' }] }), { status: 200 })
        },
      },
    )
    const withSlot = JSON.parse(String(calls[0]!.init.body)) as {
      template: { components: { parameters: { text: string }[] }[] }
    }
    expect(withSlot.template.components[0]!.parameters.map((p) => p.text)).toEqual([
      'Mira',
      'Dana',
      'https://example.test/gift/abc',
      'كل سنة وإنت بخير',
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
    expect(email.text).toContain(url)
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
    expect(email.html).not.toMatch(/SEHAM-[A-Z0-9]{5}-/)
    expect(email.text).toContain('does not mean it has arrived')
    expect(email.text).not.toContain("We're delivering")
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
