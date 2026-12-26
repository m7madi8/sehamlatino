/**
 * Documents expected checkout return handling when VERIFY has not completed yet.
 * Frontend must not re-offer pay when payment=success&order=... but order still unpaid.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'

describe('checkout return guard (academy-integration.js)', () => {
  it('keeps pay disabled when Hyp return is unresolved (success/pending + order ref)', () => {
    const js = readFileSync(
      path.join(process.cwd(), 'public/js/academy-integration.js'),
      'utf8',
    )
    expect(js).toContain('unresolvedHypReturn')
    expect(js).toMatch(/unresolvedHypReturn[\s\S]*submit\.disabled = true/)
    expect(js).toMatch(/returnParams\.payment === "success"/)
  })
})