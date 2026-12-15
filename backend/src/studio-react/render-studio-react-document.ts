import { createRequire } from 'node:module'
import type { ReactNode } from 'react'

import { normalizeStudioHeadTail } from '@/studio/normalize-head'

const require = createRequire(import.meta.url)

function renderMarkup(children: ReactNode): string {
  const { renderToStaticMarkup } = require('react-dom/server') as typeof import('react-dom/server')
  const html = renderToStaticMarkup(children)
  // React 19 hoists image resource hints into SSR markup; legacy static HTML has none.
  return html.replace(/<link\b[^>]*\brel="preload"[^>]*>/gi, '')
}

/** Full HTML document from React server markup (no Next.js App Router hydration). */
export function renderStudioReactDocument(options: {
  lang: string
  dir: 'rtl' | 'ltr'
  bodyClass: string
  seoRaw: string
  headTail: string
  children: ReactNode
}): string {
  const headTail = normalizeStudioHeadTail(options.headTail)
  const bodyInner = renderMarkup(options.children)
  return `<!DOCTYPE html>
<html dir="${options.dir}" lang="${options.lang}">
<head>
<meta charset="utf-8"/>
<meta content="width=device-width,initial-scale=1" name="viewport"/>
<!-- SEO:BEGIN -->
${options.seoRaw}
<!-- SEO:END -->
${headTail}
</head>
<body class="${options.bodyClass}">
${bodyInner}
</body>
</html>`
}