import coachingEn from '@/studio/content/coaching.en.json'
import { CoachingPageEn } from '@/studio-react/pages/CoachingPageEn'
import { renderStudioReactDocument } from '@/studio-react/render-studio-react-document'
import type { StudioPageContent } from '@/studio/types'
import { createElement } from 'react'

const content = coachingEn as StudioPageContent

export const dynamic = 'force-dynamic'

export async function GET() {
  const html = renderStudioReactDocument({
    lang: 'ar',
    dir: 'rtl',
    bodyClass: content.bodyClass,
    seoRaw: content.seoRaw,
    headTail: content.headTail,
    children: createElement(CoachingPageEn),
  })
  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}