import accessibilityAr from '@/studio/content/accessibility.ar.json'
import { AccessibilityPageAr } from '@/studio-react/pages/AccessibilityPageAr'
import { renderStudioReactDocument } from '@/studio-react/render-studio-react-document'
import type { StudioPageContent } from '@/studio/types'
import { createElement } from 'react'

const content = accessibilityAr as StudioPageContent

export const dynamic = 'force-dynamic'

export async function GET() {
  const html = renderStudioReactDocument({
    lang: 'ar',
    dir: 'rtl',
    bodyClass: content.bodyClass,
    seoRaw: content.seoRaw,
    headTail: content.headTail,
    children: createElement(AccessibilityPageAr),
  })
  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}