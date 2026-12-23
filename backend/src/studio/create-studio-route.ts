import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { normalizeStudioPageHtml } from './normalize-head'
import { renderStudioDocument } from './render-document'
import type { StudioPageContent } from './types'

/** Vercel/serverless: cwd is project root (`backend/`). Dev fallback: monorepo `seham-studio/`. */
export function resolveStudioHtmlRoot(): string {
  const siblingStudio = path.resolve(process.cwd(), '..', 'seham-studio')
  const preferSource =
    process.env.NODE_ENV === 'development' ||
    process.env.APP_ENV === 'development' ||
    process.env.STUDIO_HTML_SOURCE === 'seham-studio'
  if (preferSource && fs.existsSync(siblingStudio)) {
    return siblingStudio
  }
  const cwdMirror = path.join(process.cwd(), 'studio-html-mirror')
  if (fs.existsSync(cwdMirror)) {
    return cwdMirror
  }
  if (fs.existsSync(siblingStudio)) {
    return siblingStudio
  }
  const moduleDir = path.dirname(fileURLToPath(import.meta.url))
  return path.resolve(moduleDir, '../../../seham-studio')
}

function readSourceBytes(relativeSourceFile: string): Buffer | null {
  const sourcePath = path.join(resolveStudioHtmlRoot(), relativeSourceFile)
  return fs.existsSync(sourcePath) ? fs.readFileSync(sourcePath) : null
}

const htmlResponseHeaders = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'public, max-age=0, must-revalidate',
} as const

export function createStudioFileGet(relativeSourceFile: string, status = 200) {
  return function GET() {
    const sourceBytes = readSourceBytes(relativeSourceFile)
    if (!sourceBytes) {
      return new Response('Not Found', { status: 404 })
    }
    const html = normalizeStudioPageHtml(sourceBytes.toString('utf8'), relativeSourceFile)
    return new Response(html, { status, headers: htmlResponseHeaders })
  }
}

export function createStudioHtmlGet(
  content: StudioPageContent,
  lang: string,
  dir: 'rtl' | 'ltr',
) {
  return function GET() {
    const sourceBytes = readSourceBytes(content.sourceFile)
    if (sourceBytes) {
      const html = normalizeStudioPageHtml(sourceBytes.toString('utf8'), content.sourceFile)
      return new Response(html, { headers: htmlResponseHeaders })
    }
    const body = Buffer.from(renderStudioDocument(content, lang, dir), 'utf8')
    return new Response(body, {
      headers: htmlResponseHeaders,
    })
  }
}