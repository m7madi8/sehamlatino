import videosEn from '@/studio/content/videos.en.json'
import { VideosPageEn } from '@/studio-react/pages/VideosPageEn'
import { renderStudioReactDocument } from '@/studio-react/render-studio-react-document'
import type { StudioPageContent } from '@/studio/types'
import { createElement } from 'react'

const content = videosEn as StudioPageContent

export const dynamic = 'force-dynamic'

export async function GET() {
  const html = renderStudioReactDocument({
    lang: 'en',
    dir: 'ltr',
    bodyClass: content.bodyClass,
    seoRaw: content.seoRaw,
    headTail: content.headTail,
    children: createElement(VideosPageEn),
  })
  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}