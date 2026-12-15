import privacyAr from '@/studio/content/privacy.ar.json'
import { PrivacyPageAr } from '@/studio-react/pages/PrivacyPageAr'
import type { StudioPageContent } from '@/studio/types'
import { createElement } from 'react'

const content = privacyAr as StudioPageContent

export const dynamic = 'force-dynamic'

export async function GET() {
  const { renderStudioReactDocument } = await import('@/studio-react/render-studio-react-document')
  const html = renderStudioReactDocument({
    lang: 'ar',
    dir: 'rtl',
    bodyClass: content.bodyClass,
    seoRaw: content.seoRaw,
    headTail: content.headTail,
    children: createElement(PrivacyPageAr),
  })
  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}