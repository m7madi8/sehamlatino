import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { renderStudioDocument } from './render-document'
import type { StudioPageContent } from './types'

/** Vercel/serverless: cwd is project root (`backend/`). Dev fallback: monorepo `seham-studio/`. */
export function resolveStudioHtmlRoot(): string {
  const cwdMirror = path.join(process.cwd(), 'studio-html-mirror')
  if (fs.existsSync(cwdMirror)) {
    return cwdMirror
  }
  const siblingStudio = path.resolve(process.cwd(), '..', 'seham-studio')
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
    return new Response(sourceBytes, { status, headers: htmlResponseHeaders })
  }
}

export function createStudioHtmlGet(
  content: StudioPageContent,
  lang: string,
  dir: 'rtl' | 'ltr',
) {
  return function GET() {
    const sourceBytes = readSourceBytes(content.sourceFile)
    const body = sourceBytes ?? Buffer.from(renderStudioDocument(content, lang, dir), 'utf8')
    return new Response(body, {
      headers: htmlResponseHeaders,
    })
  }
}