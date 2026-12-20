import fs from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'

import privacyAr from '../src/studio/content/privacy.ar.json' with { type: 'json' }
import privacyEn from '../src/studio/content/privacy.en.json' with { type: 'json' }
import { PrivacyPageAr } from '../src/studio-react/pages/PrivacyPageAr.tsx'
import { PrivacyPageEn } from '../src/studio-react/pages/PrivacyPageEn.tsx'
import { createRequire } from 'node:module'

import { renderStudioDocument } from '../src/studio/render-document.ts'
import { renderStudioReactDocument } from '../src/studio-react/render-studio-react-document.ts'

const nodeRequire = createRequire(import.meta.url)
const { renderToString } = nodeRequire('react-dom/server') as typeof import('react-dom/server')

const root = path.resolve(import.meta.dirname, '../..')

function norm(html: string): string {
  return html.replace(/\r\n/g, '\n').replace(/>\s+</g, '><').trim()
}

const ar = renderStudioReactDocument({
  lang: 'ar',
  dir: 'rtl',
  bodyClass: privacyAr.bodyClass,
  seoRaw: privacyAr.seoRaw,
  headTail: privacyAr.headTail,
  children: createElement(PrivacyPageAr),
})
const en = renderStudioReactDocument({
  lang: 'en',
  dir: 'ltr',
  bodyClass: privacyEn.bodyClass,
  seoRaw: privacyEn.seoRaw,
  headTail: privacyEn.headTail,
  children: createElement(PrivacyPageEn),
})

const arFile = fs.readFileSync(path.join(root, 'seham-studio/privacy.html'), 'utf8')
const enFile = fs.readFileSync(path.join(root, 'seham-studio/en/privacy.html'), 'utf8')

console.log('AR exact', ar === arFile)
console.log('AR normalized', norm(ar) === norm(arFile))
console.log('EN exact', en === enFile)
console.log('EN normalized', norm(en) === norm(enFile))

if (norm(ar) !== norm(arFile)) {
  fs.writeFileSync(path.join(import.meta.dirname, '../.tmp-ar-react.html'), ar)
  console.log('wrote .tmp-ar-react.html')
}
if (norm(en) !== norm(enFile)) {
  fs.writeFileSync(path.join(import.meta.dirname, '../.tmp-en-react.html'), en)
  console.log('wrote .tmp-en-react.html')
}

const legAr = renderStudioDocument(privacyAr, 'ar', 'rtl')
const legEn = renderStudioDocument(privacyEn, 'en', 'ltr')
console.log('AR legacy (JSON bodyHtml) vs react full doc', legAr === ar)
console.log('EN legacy (JSON bodyHtml) vs react full doc', legEn === en)

function bodyOnly(doc: string): string {
  const m = doc.match(/<body[^>]*>([\s\S]*)<\/body>/i)
  return m?.[1] ? norm(m[1]) : ''
}

console.log('--- Intended structural deltas (no visual impact verified by pixel tests) ---')
console.log(
  'Head: React uses normalizeStudioHeadTail (/css/, /js/) for Next routes; seham-studio files use relative css/ and ../css/.',
)
console.log(
  'Body: React SSR minifies inter-tag whitespace; React 19 strips hoisted <link rel="preload"> for images.',
)
console.log('SVG: React serializes void elements with explicit close tags in some cases.')
console.log('AR body normalized match file', bodyOnly(ar) === bodyOnly(arFile))
console.log('EN body normalized match file', bodyOnly(en) === bodyOnly(enFile))
console.log('AR body normalized match legacy JSON render', bodyOnly(ar) === bodyOnly(legAr))
console.log('EN body normalized match legacy JSON render', bodyOnly(en) === bodyOnly(legEn))