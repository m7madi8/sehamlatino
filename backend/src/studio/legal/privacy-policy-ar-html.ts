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
    /sehamlatino\.com/g,
    '<a href="https://sehamlatino.com">sehamlatino.com</a>',
  )
  out = out.replace(
    /support@sehamlatino\.co(?=\.?)/g,
    `<a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>`,
  )
  return out
}

const SECTION_2_HEAD = '2.\tالمعلومات التي نجمعها.'
const SECTION_2_END = '3.\tالهدف من جمع البيانات'

/** Renders canonical source into semantic HTML without altering wording. */
export function buildPrivacyPolicyArHtml(source: string): string {
  const lines = source.split('\n')
  const bodyLines = lines.slice(1)
  const out: string[] = []
  let pBuf: string[] = []
  let ulBuf: string[] = []
  let inSection2 = false

  const flushP = () => {
    if (!pBuf.length) return
    const text = pBuf.join(' ').trim()
    if (text) out.push(`<p>${escapeHtml(text)}</p>`)
    pBuf = []
  }

  const flushUl = () => {
    if (!ulBuf.length) return
    out.push(
      '<ul class="privacy-list">' +
        ulBuf.map((li) => `<li>${escapeHtml(li.trim())}</li>`).join('') +
        '</ul>',
    )
    ulBuf = []
  }

  for (const raw of bodyLines) {
    const line = raw.replace(/\r/g, '')
    const trimmed = line.trim()
    if (!trimmed) {
      flushUl()
      flushP()
      continue
    }

    if (trimmed === SECTION_2_HEAD) {
      inSection2 = true
    } else if (trimmed === SECTION_2_END) {
      inSection2 = false
    }

    if (trimmed.startsWith('●\t') || trimmed.startsWith('●')) {
      flushP()
      ulBuf.push(trimmed.replace(/^●\t?/, ''))
      continue
    }

    if (/^\d+\.\t/.test(trimmed) || /^\d+\.\d+\./.test(trimmed)) {
      flushUl()
      flushP()
      if (inSection2) {
        out.push(`<h3 class="privacy-subheading">${escapeHtml(trimmed)}</h3>`)
      } else {
        out.push(`<h2 class="privacy-section-title">${escapeHtml(trimmed)}</h2>`)
      }
      continue
    }

    flushUl()
    pBuf.push(trimmed)
  }

  flushUl()
  flushP()

  return linkifyKnownUrls(out.join('\n'))
}

export const PRIVACY_POLICY_AR_HTML = buildPrivacyPolicyArHtml(loadPrivacyPolicyArSource())