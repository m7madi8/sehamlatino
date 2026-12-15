import privacyEn from '@/studio/content/privacy.en.json'
import { PrivacyPageEn } from '@/studio-react/pages/PrivacyPageEn'
import type { StudioPageContent } from '@/studio/types'
import { createElement } from 'react'

const content = privacyEn as StudioPageContent

export const dynamic = 'force-dynamic'

export async function GET() {
  const { renderStudioReactDocument } = await import('@/studio-react/render-studio-react-document')
  const html = renderStudioReactDocument({
    lang: 'en',
    dir: 'ltr',
    bodyClass: content.bodyClass,
    seoRaw: content.seoRaw,
    headTail: content.headTail,
    children: createElement(PrivacyPageEn),
  })
  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}