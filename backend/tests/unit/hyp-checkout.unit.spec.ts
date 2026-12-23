/**
 * @vitest-environment jsdom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const hypCheckoutSource = readFileSync(
  path.join(root, '../seham-studio/js/hyp-checkout.js'),
  'utf8',
)

type SehamHypCheckoutApi = {
  isTrustedHypCheckoutUrl: (url: string) => boolean
  assignTrustedHypCheckoutUrl: (url: string) => boolean
}

function loadSehamHypCheckout(): SehamHypCheckoutApi {
  // eslint-disable-next-line no-eval
  eval(hypCheckoutSource)
  const api = (window as unknown as { SehamHypCheckout?: SehamHypCheckoutApi }).SehamHypCheckout
  if (!api) throw new Error('SehamHypCheckout failed to load')
  return api
}

describe('SehamHypCheckout — hosted redirect trust', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    delete (window as { SehamHypCheckout?: unknown }).SehamHypCheckout
  })

  it('accepts official Hyp Pay hosted page URLs', () => {
    const hyp = loadSehamHypCheckout()
    expect(
      hyp.isTrustedHypCheckoutUrl('https://pay.hyp.co.il/p/?action=pay&Amount=5&Order=SEA-1'),
    ).toBe(true)
  })

  it('rejects non-Hyp and non-HTTPS URLs', () => {
    const hyp = loadSehamHypCheckout()
    expect(hyp.isTrustedHypCheckoutUrl('https://evil.example/phish')).toBe(false)
    expect(hyp.isTrustedHypCheckoutUrl('http://pay.hyp.co.il/p/')).toBe(false)
    expect(hyp.isTrustedHypCheckoutUrl('')).toBe(false)
  })

  it('assignTrustedHypCheckoutUrl navigates only when trusted', () => {
    const hyp = loadSehamHypCheckout()
    const assign = vi.fn()
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { assign },
    })

    const trusted = 'https://pay.hyp.co.il/p/?action=pay&Order=x'
    expect(hyp.assignTrustedHypCheckoutUrl(trusted)).toBe(true)
    expect(assign).toHaveBeenCalledWith(trusted)

    assign.mockClear()
    expect(hyp.assignTrustedHypCheckoutUrl('https://phish.test/p/')).toBe(false)
    expect(assign).not.toHaveBeenCalled()
  })
})