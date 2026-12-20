import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'

import videosAr from '../src/studio/content/videos.ar.json' with { type: 'json' }
import videosEn from '../src/studio/content/videos.en.json' with { type: 'json' }
import { VideosPageAr } from '../src/studio-react/pages/VideosPageAr.tsx'
import { VideosPageEn } from '../src/studio-react/pages/VideosPageEn.tsx'
import { renderStudioDocument } from '../src/studio/render-document.ts'
import { renderStudioReactDocument } from '../src/studio-react/render-studio-react-document.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

function norm(html: string): string {
  return html.replace(/\r\n/g, '\n').replace(/>\s+</g, '><').trim()
}

const ar = renderStudioReactDocument({
  lang: 'ar',
  dir: 'rtl',
  bodyClass: videosAr.bodyClass,
  seoRaw: videosAr.seoRaw,
  headTail: videosAr.headTail,
  children: createElement(VideosPageAr),
})
const en = renderStudioReactDocument({
  lang: 'en',
  dir: 'ltr',
  bodyClass: videosEn.bodyClass,
  seoRaw: videosEn.seoRaw,
  headTail: videosEn.headTail,
  children: createElement(VideosPageEn),
})

const arFile = fs.readFileSync(path.join(root, 'seham-studio/videos.html'), 'utf8')
const enFile = fs.readFileSync(path.join(root, 'seham-studio/en/videos.html'), 'utf8')

console.log('AR exact', ar === arFile)
console.log('AR normalized', norm(ar) === norm(arFile))
console.log('EN exact', en === enFile)
console.log('EN normalized', norm(en) === norm(enFile))

const legAr = renderStudioDocument(videosAr, 'ar', 'rtl')
const legEn = renderStudioDocument(videosEn, 'en', 'ltr')
console.log('AR legacy JSON bodyHtml render vs react', legAr === ar)
console.log('EN legacy JSON bodyHtml render vs react', legEn === en)
console.log('--- Structural note: head normalization + SSR whitespace (see privacy compare) ---')