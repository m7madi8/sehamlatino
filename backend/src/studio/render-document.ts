import { normalizeStudioHeadTail } from './normalize-head'
import type { StudioPageContent } from './types'

/** Full HTML document matching the legacy seham-studio files (no React client tree on <body>). */
export function renderStudioDocument(
  content: StudioPageContent,
  lang: string,
  dir: 'rtl' | 'ltr',
): string {
  const headTail = normalizeStudioHeadTail(content.headTail)
  return `<!DOCTYPE html>
<html dir="${dir}" lang="${lang}">
<head>
<meta charset="utf-8"/>
<meta content="width=device-width,initial-scale=1" name="viewport"/>
<!-- SEO:BEGIN -->
${content.seoRaw}
<!-- SEO:END -->
${headTail}
</head>
<body class="${content.bodyClass}">
${content.bodyHtml}
</body>
</html>`
}