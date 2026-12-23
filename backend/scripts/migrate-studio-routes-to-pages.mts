/**
 * Replace studio marketing route.ts handlers with page.tsx (React shell + Lenis).
 * Keeps 404.html/route.ts for correct HTTP status when served via middleware rewrite.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/app')

const pageTpl = `export const dynamic = 'force-dynamic'

export { default } from '@/studio/studio-marketing-page'
`

function walk(dir: string) {
  for (const name of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, name.name)
    if (name.isDirectory()) walk(full)
    else if (name.name === 'route.ts' && full.includes('studio')) {
      if (full.includes(`${path.sep}404.html${path.sep}route.ts`)) continue
      fs.unlinkSync(full)
      const pagePath = path.join(path.dirname(full), 'page.tsx')
      if (!fs.existsSync(pagePath)) {
        fs.writeFileSync(pagePath, pageTpl, 'utf8')
      }
      console.log('migrated', path.relative(app, full))
    }
  }
}

walk(path.join(app, '(studio-rtl)'))
walk(path.join(app, '(studio-ltr)'))