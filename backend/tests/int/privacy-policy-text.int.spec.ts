// @vitest-environment node
import {
  buildPrivacyPolicyArHtml,
  loadPrivacyPolicyArSource,
} from '../../src/studio/legal/privacy-policy-ar-html'
import { describe, expect, it } from 'vitest'

function normalizeComparableText(text: string): string {
  return text
    .replace(/\t/g, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/ \./g, '.')
    .replace(/\s+/g, ' ')
    .trim()
}

function stripHtmlToPlain(html: string): string {
  return normalizeComparableText(
    html
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"'),
  )
}

describe('privacy policy Arabic — text integrity', () => {
  it('renders every source line in order without wording changes', () => {
    const source = loadPrivacyPolicyArSource()
    const html = buildPrivacyPolicyArHtml(source)
    const plain = stripHtmlToPlain(html)
  let cursor = 0

    for (const raw of source.split('\n').slice(1)) {
      const line = raw.trim()
      if (!line) continue
      const chunk = normalizeComparableText(line.startsWith('●') ? line.replace(/^●\t?/, '') : line)
      const idx = plain.indexOf(chunk, cursor)
      expect(idx, `missing or reordered: ${chunk.slice(0, 60)}…`).toBeGreaterThanOrEqual(0)
      cursor = idx + chunk.length
    }
  })

  it('includes official links without changing link label text', () => {
    const html = buildPrivacyPolicyArHtml(loadPrivacyPolicyArSource())
    expect(html).toContain('<a href="https://sehamlatino.co">sehamlatino.co</a>')
    expect(html).toContain('<a href="mailto:support@sehamlatino.co">support@sehamlatino.co</a>')
  })
})