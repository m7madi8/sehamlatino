import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'

import accessibilityAr from '../src/studio/content/accessibility.ar.json' with { type: 'json' }
import accessibilityEn from '../src/studio/content/accessibility.en.json' with { type: 'json' }
import { AccessibilityPageAr } from '../src/studio-react/pages/AccessibilityPageAr.tsx'
import { AccessibilityPageEn } from '../src/studio-react/pages/AccessibilityPageEn.tsx'
import { renderStudioDocument } from '../src/studio/render-document.ts'
import { renderStudioReactDocument } from '../src/studio-react/render-studio-react-document.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

function norm(html: string): string {
  return html.replace(/\r\n/g, '\n').replace(/>\s+</g, '><').trim()
}

const ar = renderStudioReactDocument({
  lang: 'ar',
  dir: 'rtl',
  bodyClass: accessibilityAr.bodyClass,
  seoRaw: accessibilityAr.seoRaw,
  headTail: accessibilityAr.headTail,
  children: createElement(AccessibilityPageAr),
})
const en = renderStudioReactDocument({
  lang: 'en',
  dir: 'ltr',
  bodyClass: accessibilityEn.bodyClass,
  seoRaw: accessibilityEn.seoRaw,
  headTail: accessibilityEn.headTail,
  children: createElement(AccessibilityPageEn),
})

const arFile = fs.readFileSync(path.join(root, 'seham-studio/accessibility.html'), 'utf8')
const enFile = fs.readFileSync(path.join(root, 'seham-studio/en/accessibility.html'), 'utf8')

console.log('AR exact', ar === arFile)
console.log('AR normalized', norm(ar) === norm(arFile))
console.log('EN exact', en === enFile)
console.log('EN normalized', norm(en) === norm(enFile))

const legAr = renderStudioDocument(accessibilityAr, 'ar', 'rtl')
const legEn = renderStudioDocument(accessibilityEn, 'en', 'ltr')
console.log('AR legacy JSON bodyHtml render vs react', legAr === ar)
console.log('EN legacy JSON bodyHtml render vs react', legEn === en)
console.log('--- Structural note: head normalization + SSR whitespace (see privacy compare) ---')