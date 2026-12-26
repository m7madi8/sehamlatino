import { describe, expect, it } from 'vitest'

import { resolveAppEnvFromProcess } from '@/lib/env'

describe('resolveAppEnvFromProcess', () => {
  it('keeps an explicit APP_ENV', () => {
    expect(
      resolveAppEnvFromProcess({ VERCEL: '1', VERCEL_ENV: 'preview', APP_ENV: 'production' }),
    ).toBe('production')
  })

  it('maps Vercel production to APP_ENV production', () => {
    expect(resolveAppEnvFromProcess({ VERCEL: '1', VERCEL_ENV: 'production' })).toBe('production')
  })

  it('maps Vercel preview to APP_ENV staging', () => {
    expect(resolveAppEnvFromProcess({ VERCEL: '1', VERCEL_ENV: 'preview' })).toBe('staging')
  })

  it('requires APP_ENV outside Vercel', () => {
    expect(() => resolveAppEnvFromProcess({})).toThrow(/APP_ENV/)
  })
})