// @vitest-environment node
import { POST as supportPOST } from '@/server/academy-v1/routes/support-requests'
import { SUPPORT_EMAIL } from '@/lib/email-identity'
import { resetEnvCacheForTests } from '@/lib/env'
import { SUPPORT_REQUEST_CATEGORIES } from '@/services/support-requests'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

const originalFetch = globalThis.fetch

beforeAll(() => {
  process.env.EMAIL_PROVIDER = 'resend'
  process.env.EMAIL_API_KEY = process.env.EMAIL_API_KEY || 're_test_support_int'
  process.env.EMAIL_FROM = process.env.EMAIL_FROM || 'Seham Latino <seham@sehamlatino.co>'
  resetEnvCacheForTests()
})

function uniqueIp(): string {
  return `sup-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

const SUPPORT_PHONE = { whatsappCountryCode: '+972', whatsappNationalNumber: '501234567' }

function postSupport(body: Record<string, unknown>, locale: 'ar' | 'en' = 'ar') {
  return supportPOST(
    new Request(`http://localhost/api/academy/v1/support-requests?locale=${locale}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
        'X-Forwarded-For': uniqueIp(),
        'Idempotency-Key': `test-${Math.random().toString(36).slice(2)}`,
      },
      body: JSON.stringify(body),
    }),
  )
}

afterEach(() => {
  globalThis.fetch = originalFetch
  vi.restoreAllMocks()
  resetEnvCacheForTests()
})

describe('support-requests', () => {
  it('accepts each category in Arabic and English via Resend', async () => {
    const sentBodies: Record<string, unknown>[] = []
    globalThis.fetch = vi.fn().mockImplementation(async (_url, init) => {
      sentBodies.push(JSON.parse(String(init?.body)))
      return {
        status: 200,
        json: async () => ({ id: 'msg-support-test' }),
      }
    }) as typeof fetch

    for (const category of SUPPORT_REQUEST_CATEGORIES) {
      for (const locale of ['ar', 'en'] as const) {
        const res = await postSupport(
          {
            fullName: locale === 'en' ? 'Test User' : 'مستخدمة تجريبية',
            email: `support-${category}-${locale}@example.test`,
            message:
              locale === 'en'
                ? `Help with ${category} — need assistance please.`
                : `مساعدة بخصوص ${category} — أحتاج دعمًا من فضلكم.`,
            category,
            honeypot: '',
            ...SUPPORT_PHONE,
          },
          locale,
        )
        expect(res.status).toBe(201)
        const json = (await res.json()) as { accepted?: boolean; requestReference?: string }
        expect(json.accepted).toBe(true)
        expect(json.requestReference).toMatch(/^SUP-\d{8}-/)
      }
    }

    expect(sentBodies.length).toBe(SUPPORT_REQUEST_CATEGORIES.length * 2)
    for (const body of sentBodies) {
      expect(body.to).toEqual([SUPPORT_EMAIL])
      expect(body.reply_to).toMatch(/@example\.test$/)
      expect(body.from).toBeTruthy()
      expect(body.subject).toBeTruthy()
      expect(String(body.html)).toContain(SUPPORT_EMAIL.split('@')[0])
    }
  })

  it('rejects registration-only fields on support endpoint', async () => {
    const res = await postSupport({
      category: 'account',
      fullName: 'User',
      email: 'user@example.test',
      message: 'Valid message with enough length.',
      promoCode: 'SHOULD-NOT',
      ...SUPPORT_PHONE,
    })
    expect(res.status).toBe(400)
    const json = (await res.json()) as { code?: string }
    expect(json.code).toBe('forbidden_fields')
  })

  it('rejects honeypot spam', async () => {
    const res = await postSupport({
      fullName: 'Bot',
      email: 'bot@evil.test',
      message: 'spam message content here',
      category: 'account',
      honeypot: 'http://spam.test',
      ...SUPPORT_PHONE,
    })
    expect(res.status).toBe(400)
  })

  it('does not succeed when Resend rejects', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      status: 422,
      json: async () => ({ message: 'Invalid recipient' }),
    }) as typeof fetch

    const res = await postSupport({
      fullName: 'User',
      email: 'user@example.test',
      message: 'Valid message with enough length.',
      category: 'payment',
      ...SUPPORT_PHONE,
    })
    expect(res.status).toBe(422)
    const json = (await res.json()) as { code?: string }
    expect(json.code).toBe('email_rejected')
  })
})