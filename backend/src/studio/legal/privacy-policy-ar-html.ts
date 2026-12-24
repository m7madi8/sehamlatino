import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { SUPPORT_EMAIL } from '@/lib/email-identity'
import { escapeHtml } from '@/lib/escape-html'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SOURCE_PATH = path.join(__dirname, 'privacy-policy-ar.source.txt')

export function loadPrivacyPolicyArSource(): string {
  return readFileSync(SOURCE_PATH, 'utf8').replace(/\r\n/g, '\n')
}

function linkifyKnownUrls(html: string): string {
  let out = html
  out = out.replace(
    /(?<!@)sehamlatino\.co/g,
    '<a href="https://sehamlatino.co">sehamlatino.co</a>',
  )
  out = out.replace(
    /support@sehamlatino\.co/g,
    `<a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>`,
  )
  return out
}

const SECTION_2_HEAD = '2.\tالمعلومات التي نجمعها.'
const SECTION_2_END = '3.\tالهدف من جمع البيانات'

function wrapRevealBlock(lines: string[]): string {
  return `<section class="privacy-reveal-block privacy-shell block legal-quiet"><div class="privacy-prose bodycopy legal-document">\n${lines.join('\n')}\n</div></section>`
}

/** Renders canonical source into semantic HTML without altering wording. */
export function buildPrivacyPolicyArHtml(source: string): string {
  const lines = source.split('\n')
  const bodyLines = lines.slice(1)
  const intro: string[] = []
  const blocks: string[][] = []
  let current: string[] = []
  let phase: 'intro' | 'sections' = 'intro'
  let inSection2 = false
  let pBuf: string[] = []
  let ulBuf: string[] = []

  const flushP = () => {
    if (!pBuf.length) return
    for (const part of pBuf) {
      const text = part.trim()
      if (text) {
        const tag = `<p>${escapeHtml(text)}</p>`
        if (phase === 'intro') intro.push(tag)
        else current.push(tag)
      }
    }
    pBuf = []
  }

  const flushUl = () => {
    if (!ulBuf.length) return
    const tag =
      '<ul class="privacy-list">' +
      ulBuf.map((li) => `<li>${escapeHtml(li.trim())}</li>`).join('') +
      '</ul>'
    if (phase === 'intro') intro.push(tag)
    else current.push(tag)
    ulBuf = []
  }

  const pushBlock = () => {
    if (!current.length) return
    blocks.push(current)
    current = []
  }

  for (const raw of bodyLines) {
    const line = raw.replace(/\r/g, '')
    const trimmed = line.trim()
    if (!trimmed) {
      flushUl()
      flushP()
      continue
    }

    if (trimmed.startsWith('●\t') || trimmed.startsWith('●')) {
      flushP()
      ulBuf.push(trimmed.replace(/^●\t?/, ''))
      continue
    }

    if (/^\d+\.\t/.test(trimmed) || /^\d+\.\d+\./.test(trimmed)) {
      flushUl()
      flushP()
      if (trimmed === SECTION_2_HEAD) {
        if (phase === 'sections') pushBlock()
        else phase = 'sections'
        inSection2 = true
        current.push(`<h2 class="privacy-section-title">${escapeHtml(trimmed)}</h2>`)
        continue
      }
      if (trimmed === SECTION_2_END) {
        inSection2 = false
        pushBlock()
        phase = 'sections'
        current.push(`<h2 class="privacy-section-title">${escapeHtml(trimmed)}</h2>`)
        continue
      }
      if (inSection2) {
        pushBlock()
        phase = 'sections'
        current.push(`<h3 class="privacy-subheading">${escapeHtml(trimmed)}</h3>`)
        continue
      }
      if (phase === 'intro') phase = 'sections'
      else pushBlock()
      current.push(`<h2 class="privacy-section-title">${escapeHtml(trimmed)}</h2>`)
      continue
    }

    flushUl()
    pBuf.push(trimmed)
  }

  flushUl()
  flushP()
  pushBlock()

  const parts: string[] = []
  if (intro.length) {
    parts.push(
      `<section class="privacy-intro-block privacy-shell" data-seham-reveal-skip data-privacy-intro><div class="privacy-prose bodycopy legal-document">\n${intro.join('\n')}\n</div></section>`,
    )
  }
  for (const block of blocks) {
    parts.push(wrapRevealBlock(block))
  }

  return linkifyKnownUrls(parts.join('\n'))
}

export const PRIVACY_POLICY_AR_HTML = buildPrivacyPolicyArHtml(loadPrivacyPolicyArSource())