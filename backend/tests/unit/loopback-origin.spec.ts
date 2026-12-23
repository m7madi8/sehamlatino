import { describe, expect, it } from 'vitest'

import {
  isLoopbackOriginAlias,
  normalizeLoopbackDevUrl,
} from '@/lib/loopback-origin'

describe('loopback origin normalization', () => {
  it('rewrites 127.0.0.1 to localhost in development URLs', () => {
    expect(normalizeLoopbackDevUrl('http://127.0.0.1:3000', 'development')).toBe(
      'http://localhost:3000',
    )
  })

  it('leaves production URLs unchanged', () => {
    expect(normalizeLoopbackDevUrl('https://127.0.0.1:3000', 'production')).toBe(
      'https://127.0.0.1:3000',
    )
  })

  it('allows 127.0.0.1 Origin when localhost is trusted (dev)', () => {
    expect(
      isLoopbackOriginAlias('http://127.0.0.1:3000', ['http://localhost:3000']),
    ).toBe(true)
  })
})