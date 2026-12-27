import { afterEach, describe, expect, it, vi } from 'vitest'

const playwrightLaunchMock = vi.fn()
const puppeteerLaunchMock = vi.fn()

vi.mock('playwright-core', () => ({
  chromium: {
    launch: (...args: unknown[]) => playwrightLaunchMock(...args),
  },
}))

vi.mock('puppeteer-core', () => ({
  default: {
    defaultArgs: async ({ args }: { args: string[] }) => args,
    launch: (...args: unknown[]) => puppeteerLaunchMock(...args),
  },
}))

vi.mock('@sparticuz/chromium', () => ({
  default: {
    args: ['--disable-dev-shm-usage', '--single-process'],
    headless: true,
    executablePath: async () => '/tmp/chromium',
  },
}))

const SAMPLE_HTML = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><h1>Invoice</h1></body></html>`

const fakeBrowser = () => ({
  newPage: vi.fn(async () => ({
    setContent: vi.fn(),
    pdf: vi.fn(async () =>
      Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(500, 0x20)]),
    ),
  })),
  close: vi.fn(),
})

describe('commerce-invoice-pdf', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    playwrightLaunchMock.mockReset()
    puppeteerLaunchMock.mockReset()
  })

  it('rejects empty html', async () => {
    const { renderHtmlToPdfBuffer } = await import('@/services/commerce-invoice-pdf')
    vi.stubEnv('VERCEL', '1')
    const result = await renderHtmlToPdfBuffer('   ')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toBe('empty_html')
  })

  it('detects serverless pdf runtime', async () => {
    const { isServerlessPdfEnvironment } = await import('@/services/commerce-invoice-pdf')
    expect(isServerlessPdfEnvironment({ VERCEL: '1' })).toBe(true)
    expect(isServerlessPdfEnvironment({ VERCEL_ENV: 'production' })).toBe(true)
    expect(isServerlessPdfEnvironment({ AWS_LAMBDA_FUNCTION_NAME: 'fn' })).toBe(true)
    expect(isServerlessPdfEnvironment({})).toBe(false)
  })

  it('launches sparticuz chromium via puppeteer on Vercel', async () => {
    puppeteerLaunchMock.mockResolvedValue(fakeBrowser())
    const { renderHtmlToPdfBuffer } = await import('@/services/commerce-invoice-pdf')
    vi.stubEnv('VERCEL', '1')
    const result = await renderHtmlToPdfBuffer(SAMPLE_HTML)
    expect(result.ok).toBe(true)
    expect(puppeteerLaunchMock).toHaveBeenCalledWith(
      expect.objectContaining({
        executablePath: '/tmp/chromium',
        headless: 'shell',
        args: expect.arrayContaining(['--single-process']),
      }),
    )
    expect(playwrightLaunchMock).not.toHaveBeenCalled()
  })

  it('returns pdf buffer with %PDF signature when browser succeeds', async () => {
    puppeteerLaunchMock.mockResolvedValue(fakeBrowser())
    vi.stubEnv('VERCEL', '1')
    const { renderHtmlToPdfBuffer } = await import('@/services/commerce-invoice-pdf')
    const result = await renderHtmlToPdfBuffer(SAMPLE_HTML)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.buffer.subarray(0, 4).toString()).toBe('%PDF')
      expect(result.buffer.length).toBeGreaterThan(10)
    }
  })

  it('returns failure reason when chromium launch throws', async () => {
    puppeteerLaunchMock.mockRejectedValue(new Error('browser OOM'))
    vi.stubEnv('VERCEL', '1')
    const { renderHtmlToPdfBuffer } = await import('@/services/commerce-invoice-pdf')
    const result = await renderHtmlToPdfBuffer(SAMPLE_HTML)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toContain('browser OOM')
  })
})