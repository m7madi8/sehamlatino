/**
 * Extracts post-menu / pre-footer HTML from studio JSON bodyHtml into TS modules.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const pages = [
  { id: 'about.ar', exportName: 'ABOUT_MARKETING_HTML_AR' },
  { id: 'about.en', exportName: 'ABOUT_MARKETING_HTML_EN' },
  { id: 'classes.ar', exportName: 'CLASSES_MARKETING_HTML_AR' },
  { id: 'classes.en', exportName: 'CLASSES_MARKETING_HTML_EN' },
  { id: 'coaching.ar', exportName: 'COACHING_MARKETING_HTML_AR' },
  { id: 'coaching.en', exportName: 'COACHING_MARKETING_HTML_EN' },
] as const

function extractFragment(bodyHtml: string): string {
  const dialogEnd = bodyHtml.indexOf('</dialog>')
  const footerStart = bodyHtml.indexOf('<footer class="sl-footer"')
  if (dialogEnd === -1 || footerStart === -1) {
    throw new Error('Could not locate dialog/footer boundaries')
  }
  return bodyHtml.slice(dialogEnd + '</dialog>'.length, footerStart).trim()
}

function toTsExport(exportName: string, html: string): string {
  const escaped = html.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${')
  return `/** Auto-generated from studio JSON bodyHtml — do not edit by hand */\nexport const ${exportName} = \`${escaped}\`\n`
}

for (const page of pages) {
  const jsonPath = path.join(backendRoot, 'src/studio/content', `${page.id}.json`)
  const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as { bodyHtml: string }
  const fragment = extractFragment(raw.bodyHtml)
  const outPath = path.join(
    backendRoot,
    'src/studio-react/bodies',
    `${page.id.replace('.', '-')}.ts`,
  )
  fs.mkdirSync(path.dirname(outPath), { recursive: true })
  fs.writeFileSync(outPath, toTsExport(page.exportName, fragment), 'utf8')
  console.log('wrote', outPath, `(${fragment.length} chars)`)
}