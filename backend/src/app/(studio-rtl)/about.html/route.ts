import aboutAr from '@/studio/content/about.ar.json'
import { AboutPageAr } from '@/studio-react/pages/AboutPageAr'
import { renderStudioReactDocument } from '@/studio-react/render-studio-react-document'
import type { StudioPageContent } from '@/studio/types'
import { createElement } from 'react'

const content = aboutAr as StudioPageContent

export const dynamic = 'force-dynamic'

export async function GET() {
  const html = renderStudioReactDocument({
    lang: 'ar',
    dir: 'rtl',
    bodyClass: content.bodyClass,
    seoRaw: content.seoRaw,
    headTail: content.headTail,
    children: createElement(AboutPageAr),
  })
  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}