import classesEn from '@/studio/content/classes.en.json'
import { ClassesPageEn } from '@/studio-react/pages/ClassesPageEn'
import { renderStudioReactDocument } from '@/studio-react/render-studio-react-document'
import type { StudioPageContent } from '@/studio/types'
import { createElement } from 'react'

const content = classesEn as StudioPageContent

export const dynamic = 'force-dynamic'

export async function GET() {
  const html = renderStudioReactDocument({
    lang: 'en',
    dir: 'ltr',
    bodyClass: content.bodyClass,
    seoRaw: content.seoRaw,
    headTail: content.headTail,
    children: createElement(ClassesPageEn),
  })
  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}