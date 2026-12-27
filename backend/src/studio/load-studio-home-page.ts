import fs from 'node:fs'
import path from 'node:path'

import { resolveStudioHtmlRoot } from './create-studio-route'
import { injectPublicMotionAssets, normalizeStudioPageHtml } from './normalize-head'

export type StudioHomePageDocument = {
  dir: 'rtl' | 'ltr'
  lang: string
  bodyClass: string
  headInnerHtml: string
  bodyHtml: string
}

function readNormalizedHomeHtml(relativeSourceFile: string): string {
  const full = path.join(resolveStudioHtmlRoot(), relativeSourceFile)
  if (!fs.existsSync(full)) {
    throw new Error(`Studio home source missing: ${relativeSourceFile}`)
  }
  return normalizeStudioPageHtml(fs.readFileSync(full, 'utf8'), relativeSourceFile)
}

export function loadStudioHomePage(relativeSourceFile: string): StudioHomePageDocument {
  const html = readNormalizedHomeHtml(relativeSourceFile)
  const dirMatch = html.match(/<html[^>]*\sdir=["'](rtl|ltr)["']/i)
  const langMatch = html.match(/<html[^>]*\slang=["']([^"']+)["']/i)
  const bodyClassMatch = html.match(/<body[^>]*\sclass=["']([^"']*)["']/i)
  const headOpen = html.match(/<head[^>]*>/i)
  const headClose = html.indexOf('</head>')
  const bodyOpen = html.match(/<body[^>]*>/i)
  const bodyClose = html.lastIndexOf('</body>')
  if (!headOpen || headClose < 0 || !bodyOpen || bodyClose < 0) {
    throw new Error(`Invalid studio home HTML: ${relativeSourceFile}`)
  }

  const headInnerHtml = injectPublicMotionAssets(
    html.slice(headOpen.index! + headOpen[0].length, headClose).trim(),
    relativeSourceFile,
  )
  const bodyHtml = html.slice(bodyOpen.index! + bodyOpen[0].length, bodyClose).trim()

  return {
    dir: (dirMatch?.[1] as 'rtl' | 'ltr') ?? 'rtl',
    lang: langMatch?.[1] ?? 'ar',
    bodyClass: bodyClassMatch?.[1] ?? 'page-index',
    headInnerHtml,
    bodyHtml,
  }
}