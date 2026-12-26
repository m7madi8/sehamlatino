import { afterEach, describe, expect, it, vi } from 'vitest'

import { sendViaResend } from '@/services/email-providers/resend'

describe('Resend idempotency header', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('passes the stable event key to Resend', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 'email-1' }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const result = await sendViaResend({
      apiKey: 'test-key',
      from: 'Seham <mail@sehamlatino.co>',
      to: 'buyer@example.test',
      subject: 'Payment confirmed',
      html: '<p>Paid</p>',
      text: 'Paid',
      idempotencyKey: 'seham-outbox-abc123',
    })
    expect(result).toEqual({ acceptance: 'accepted', id: 'email-1' })
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit
    expect(new Headers(init.headers).get('Idempotency-Key')).toBe('seham-outbox-abc123')
  })
})
