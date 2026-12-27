// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  assertHypDisplayCurrency,
  buildHypSignRequestParams,
  buildHostedPaymentUrl,
  classifyHypVerifyOutcome,
  createHypHostedSignSession,
  describeHypWebhookResearchStatus,
  getHypPayConfigFromEnv,
  hypAmountMatchesMinor,
  hypMajorToMinor,
  HypError,
  isHypPayConfigured,
  isHypPayOperational,
  maskHypSecretsInQuery,
  minorToHypAmountString,
  parseHypQueryResponse,
  parseRedirectParamsPreservingOrder,
  resolveHypRedirectDisplayCurrency,
  resolveHypRedirectOrderReference,
  requestPaymentPageSign,
  resetHypConfigCacheForTests,
  resolveHypSignTash,
  validateHypTerminalForDeployment,
  verifyHypRedirect,
} from '@/services/hyp'

const BASE_ENV = { ...process.env }

function restoreEnv() {
  process.env = { ...BASE_ENV }
  resetHypConfigCacheForTests()
}

afterEach(() => {
  restoreEnv()
  vi.restoreAllMocks()
})

describe('Hyp configuration', () => {
  it('reports not configured when credentials missing', () => {
    process.env.HYP_PAYMENTS_ENABLED = 'true'
    delete process.env.HYP_TERMINAL_ID
    delete process.env.HYP_API_KEY
    delete process.env.HYP_API_PASSP
    resetHypConfigCacheForTests()

    const cfg = getHypPayConfigFromEnv()
    expect(isHypPayConfigured(cfg)).toBe(false)
    expect(isHypPayOperational(cfg)).toBe(false)
  })

  it('is operational only when enabled and credentials present', () => {
    process.env.HYP_PAYMENTS_ENABLED = 'true'
    process.env.HYP_TERMINAL_ID = '0010012345'
    process.env.HYP_API_KEY = 'test-key'
    process.env.HYP_API_PASSP = 'test-pass'
    resetHypConfigCacheForTests()

    expect(isHypPayOperational()).toBe(true)
  })

  it('blocks live terminal on staging APP_ENV', () => {
    process.env.APP_ENV = 'staging'
    process.env.HYP_PAYMENTS_ENABLED = 'true'
    process.env.HYP_TERMINAL_ID = '9990012345'
    process.env.HYP_API_KEY = 'k'
    process.env.HYP_API_PASSP = 'p'
    resetHypConfigCacheForTests()

    const guard = validateHypTerminalForDeployment()
    expect(guard.ok).toBe(false)
    if (!guard.ok) expect(guard.code).toBe('HYP_LIVE_TERMINAL_FORBIDDEN')
  })
})

describe('Hyp currency mapping', () => {
  it('converts minor units to Hyp major Amount without rounding drift', () => {
    expect(minorToHypAmountString(11000)).toBe('110')
    expect(minorToHypAmountString(1099)).toBe('10.99')
    expect(minorToHypAmountString(100)).toBe('1')
    expect(minorToHypAmountString(1)).toBe('0.01')
  })

  it('matches Hyp major strings back to minor', () => {
    expect(hypMajorToMinor('10.99')).toBe(1099)
    expect(hypAmountMatchesMinor('10.99', 1099)).toBe(true)
    expect(hypAmountMatchesMinor(110, 11000)).toBe(true)
  })

  it('rejects unsupported catalog currencies', () => {
    expect(() => assertHypDisplayCurrency('GBP')).toThrow(HypError)
  })

  it('rejects zero minor amount', () => {
    expect(() => minorToHypAmountString(0)).toThrow(HypError)
  })
})

describe('Hyp SIGN request construction', () => {
  it('builds APISign SIGN params with Order reference and Coin', () => {
    process.env.HYP_PAYMENTS_ENABLED = 'false'
    process.env.HYP_TERMINAL_ID = '0010012345'
    process.env.HYP_API_KEY = 'key'
    process.env.HYP_API_PASSP = 'pass'
    resetHypConfigCacheForTests()

    const { params, hypAmount } = buildHypSignRequestParams({
      orderReference: 'SEA-20251211-A1B2C3',
      currency: 'ILS',
      amountMinor: 25000,
      customer: { email: 'student@example.test', firstName: 'Sara', lastName: 'Test' },
      description: 'Bachata course',
    })

    expect(params.get('What')).toBe('SIGN')
    expect(params.get('Sign')).toBe('True')
    expect(params.get('Order')).toBe('SEA-20251211-A1B2C3')
    expect(params.get('Fild1')).toBe('SEA-20251211-A1B2C3')
    expect(params.get('Coin')).toBe('1')
    expect(params.get('Amount')).toBe(hypAmount)
    expect(hypAmount).toBe('250')
    expect(params.get('Tash')).toBe('1')
    expect(params.get('FixTash')).toBe('False')
    expect(params.get('tashType')).toBe('1')
  })

  it('caps ILS installments (Tash) by server-side amount after discounts', () => {
    process.env.HYP_PAYMENTS_ENABLED = 'false'
    process.env.HYP_TERMINAL_ID = '0010012345'
    process.env.HYP_API_KEY = 'key'
    process.env.HYP_API_PASSP = 'pass'
    resetHypConfigCacheForTests()

    const customer = { email: 'student@example.test' }

    const cases = [
      { label: '499.99 ILS', amountMinor: 49_999, expectedTash: '1' },
      { label: '500 ILS', amountMinor: 50_000, expectedTash: '2' },
      { label: '1200 ILS', amountMinor: 120_000, expectedTash: '2' },
      { label: '1200.01 ILS', amountMinor: 120_001, expectedTash: '3' },
    ] as const

    for (const { amountMinor, expectedTash } of cases) {
      expect(resolveHypSignTash(amountMinor, 'ILS')).toBe(Number(expectedTash))
      const { params } = buildHypSignRequestParams({
        orderReference: 'SEA-TASH',
        currency: 'ILS',
        amountMinor,
        customer,
      })
      expect(params.get('Tash'), `amountMinor=${amountMinor}`).toBe(expectedTash)
      expect(params.get('FixTash'), `amountMinor=${amountMinor}`).toBe('False')
      expect(params.get('tashType'), `amountMinor=${amountMinor}`).toBe('1')
    }
  })

  it('uses Tash=1 for non-ILS Hyp SIGN amounts', () => {
    process.env.HYP_PAYMENTS_ENABLED = 'false'
    process.env.HYP_TERMINAL_ID = '0010012345'
    process.env.HYP_API_KEY = 'key'
    process.env.HYP_API_PASSP = 'pass'
    resetHypConfigCacheForTests()

    expect(resolveHypSignTash(200_000, 'USD')).toBe(1)
    const { params } = buildHypSignRequestParams({
      orderReference: 'SEA-USD',
      currency: 'USD',
      amountMinor: 200_000,
    })
    expect(params.get('Tash')).toBe('1')
    expect(params.get('tashType')).toBe('1')
  })
})

describe('Hyp response parsing and VERIFY classification', () => {
  it('parses URL-encoded bodies', () => {
    const parsed = parseHypQueryResponse('CCode=0&Id=123')
    expect(parsed.params.CCode).toBe('0')
    expect(parsed.params.Id).toBe('123')
  })

  it('rejects HTML error pages', () => {
    expect(() => parseHypQueryResponse('<html>error</html>')).toThrow(HypError)
  })

  it('classifies VERIFY success and decline', () => {
    expect(classifyHypVerifyOutcome({ ok: true, text: 'CCode=0' }).outcome).toBe('paid')
    expect(classifyHypVerifyOutcome({ ok: true, text: 'CCode=1' }).outcome).toBe('needs_review')
    expect(classifyHypVerifyOutcome({ ok: true, text: '' }).outcome).toBe('retryable')
  })

  it('preserves redirect parameter order for VERIFY', () => {
    const raw = 'Id=1&CCode=0&Order=SEA-1'
    const parsed = parseRedirectParamsPreservingOrder(raw)
    expect(parsed.raw).toBe(raw)
    expect(parsed.map.Order).toBe('SEA-1')
  })

  it('resolves merchant ref from Fild1 when Order is Hyp internal', () => {
    const sehamRef = 'SEA-20261226-26D03363FD'
    const resolved = resolveHypRedirectOrderReference({
      Order: '80729142',
      Fild1: sehamRef,
      Id: '537052100',
    })
    expect(resolved).toEqual({ ok: true, orderReference: sehamRef })
  })

  it('maps Hyp Currency=1 on redirect to ILS (production shape)', () => {
    expect(
      resolveHypRedirectDisplayCurrency({
        Currency: '1',
        Amount: '3.35',
        Coin: '1',
      }),
    ).toBe('ILS')
  })

  it('rejects two different Seham public refs on Order and Fild1', () => {
    const resolved = resolveHypRedirectOrderReference({
      Order: 'SEA-20261226-26D03363FD',
      Fild1: 'SEA-20261226-AABBCCDDEE',
    })
    expect(resolved).toEqual({ ok: false, code: 'ORDER_REFERENCE_MISMATCH' })
  })
})

describe('Hyp client (mocked network)', () => {
  function enableHypEnv() {
    process.env.APP_ENV = 'test'
    process.env.HYP_PAYMENTS_ENABLED = 'true'
    process.env.HYP_TERMINAL_ID = '0010012345'
    process.env.HYP_API_KEY = 'key'
    process.env.HYP_API_PASSP = 'pass'
    resetHypConfigCacheForTests()
  }

  it('throws on SIGN when response invalid', async () => {
    enableHypEnv()
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => 'CCode=999',
    } as Response)

    const { params } = buildHypSignRequestParams({
      orderReference: 'SEA-1',
      currency: 'USD',
      amountMinor: 1999,
    })

    await expect(requestPaymentPageSign(params, fetchFn)).rejects.toMatchObject({
      code: 'HYP_SIGN_FAILED',
    })
  })

  it('returns hosted URL on successful SIGN', async () => {
    enableHypEnv()
    const signed = 'action=pay&signature=abc123&Amount=19.99'
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => signed,
    } as Response)

    const session = await createHypHostedSignSession(
      {
        orderReference: 'SEA-20251211-XYZ',
        currency: 'USD',
        amountMinor: 1999,
      },
      { fetch: fetchFn },
    )

    expect(session.redirectUrl).toBe(buildHostedPaymentUrl(signed))
    expect(session.chargeAmountMinor).toBe(1999)
    expect(session.hypAmount).toBe('19.99')
  })

  it('propagates SIGN network failures', async () => {
    enableHypEnv()
    const fetchFn = vi.fn().mockRejectedValue(new Error('network down'))
    await expect(requestPaymentPageSign(new URLSearchParams('x=1'), fetchFn)).rejects.toMatchObject({
      code: 'HYP_NETWORK',
    })
  })

  it('returns unavailable VERIFY on network failure', async () => {
    enableHypEnv()
    const failResult = await verifyHypRedirect(
      'Id=9&CCode=0&Order=SEA-1',
      vi.fn().mockRejectedValue(new Error('x')),
    )
    expect(failResult.outcome).toBe('retryable')
  })

  it('classifies VERIFY CCode=200 as needs_review (request error, not declined)', async () => {
    enableHypEnv()
    const verifyFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => 'CCode=200',
    } as Response)

    const result = await verifyHypRedirect('Id=9&CCode=0&Order=SEA-1', verifyFetch)
    expect(result.outcome).toBe('needs_review')
    expect(result.verified).toBe(false)
    expect(result.ccode).toBe('200')
  })

  it('classifies VERIFY CCode=999 as retryable', async () => {
    enableHypEnv()
    const verifyFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => 'CCode=999',
    } as Response)
    const result = await verifyHypRedirect('Id=9&CCode=0&Order=SEA-1', verifyFetch)
    expect(result.outcome).toBe('retryable')
  })

  it('classifies VERIFY CCode=902 as configuration_error', async () => {
    enableHypEnv()
    const verifyFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => 'CCode=902',
    } as Response)
    const result = await verifyHypRedirect('Id=9&CCode=0&Order=SEA-1', verifyFetch)
    expect(result.outcome).toBe('configuration_error')
  })

  it('classifies successful VERIFY from mocked gateway', async () => {
    enableHypEnv()
    const verifyFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => 'CCode=0',
    } as Response)

    const okResult = await verifyHypRedirect('Id=9&CCode=0&Order=SEA-1', verifyFetch)
    expect(okResult.outcome).toBe('paid')
    expect(okResult.verified).toBe(true)
  })

  it('throws HYP_DISABLED when payments not enabled', async () => {
    process.env.HYP_PAYMENTS_ENABLED = 'false'
    resetHypConfigCacheForTests()
    await expect(
      createHypHostedSignSession({
        orderReference: 'SEA-1',
        currency: 'ILS',
        amountMinor: 100,
      }),
    ).rejects.toMatchObject({ code: 'HYP_DISABLED' })
  })
})

describe('Hyp logging hygiene', () => {
  it('redacts sensitive query keys', () => {
    const masked = maskHypSecretsInQuery('KEY=secret&PassP=pw&Order=1')
    expect(masked).toContain('KEY=[redacted]')
    expect(masked).toContain('PassP=[redacted]')
    expect(masked).toContain('Order=1')
    expect(masked).not.toContain('secret')
  })
})

describe('Hyp webhook research snapshot', () => {
  it('documents Pay vs Enterprise webhook status', () => {
    const status = describeHypWebhookResearchStatus()
    expect(status.payProductDocumentedWebhook).toBe(false)
    expect(status.sehamPhase1WebhookVerifierImplemented).toBe(false)
    expect(status.enterpriseSnsWebhooksDocumented).toBe(true)
  })
})