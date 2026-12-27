import { describe, expect, it } from 'vitest'

import { injectPublicMotionAssets } from '@/studio/normalize-head'

describe('injectPublicMotionAssets (contact scope)', () => {
  const baseHead = '<script defer src="/js/studio.js"></script>'

  it('skips section-reveal injection for Arabic contact.html', () => {
    const out = injectPublicMotionAssets(baseHead, 'contact.html')
    expect(out).not.toContain('section-reveal.js')
    expect(out).not.toContain('js-seham-reveal-pending')
    expect(out).toContain('heading-display-safe.css')
  })

  it('skips section-reveal injection for English contact.html', () => {
    const out = injectPublicMotionAssets(baseHead, 'en/contact.html')
    expect(out).not.toContain('section-reveal.js')
    expect(out).toContain('heading-display-safe.css')
  })

  it('still injects section-reveal for non-contact marketing pages', () => {
    const out = injectPublicMotionAssets(baseHead, 'about.html')
    expect(out).toContain('section-reveal.js')
    expect(out).toContain('js-seham-reveal-pending')
  })
})