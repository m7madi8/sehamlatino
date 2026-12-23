/**
 * Copies studio static assets required for migrated pages into backend/public.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, statSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const studio = path.join(root, 'seham-studio')
const pub = path.join(root, 'backend/public')
const htmlMirror = path.join(root, 'backend/studio-html-mirror')

const SKIP_DIRS = new Set(['dev', 'tools', 'node_modules', '.git'])

function copyStudioHtmlMirror(srcDir: string, destDir: string, rel = ''): void {
  for (const name of readdirSync(srcDir)) {
    if (!rel && SKIP_DIRS.has(name)) continue
    const src = path.join(srcDir, name)
    const st = statSync(src)
    const relPath = rel ? path.join(rel, name) : name
    if (st.isDirectory()) {
      copyStudioHtmlMirror(src, destDir, relPath)
      continue
    }
    if (!name.endsWith('.html')) continue
    const dest = path.join(destDir, relPath)
    mkdirSync(path.dirname(dest), { recursive: true })
    cpSync(src, dest, { force: true })
  }
}

const DIRS = ['css', 'js', 'vendor', 'img', 'assets'] as const
const ROOT_FILES = ['robots.txt', 'sitemap.xml'] as const

mkdirSync(pub, { recursive: true })

rmSync(htmlMirror, { recursive: true, force: true })
mkdirSync(htmlMirror, { recursive: true })
copyStudioHtmlMirror(studio, htmlMirror)
console.log('synced studio HTML -> studio-html-mirror/')

for (const file of ROOT_FILES) {
  const src = path.join(studio, file)
  const dest = path.join(pub, file)
  if (!existsSync(src)) {
    console.warn('skip missing', src)
    continue
  }
  cpSync(src, dest, { force: true })
  console.log('synced', file, '-> public/' + file)
}

for (const dir of DIRS) {
  const src = path.join(studio, dir)
  const dest = path.join(pub, dir)
  if (!existsSync(src)) {
    console.warn('skip missing', src)
    continue
  }
  cpSync(src, dest, { recursive: true, force: true })
  console.log('synced', dir, '-> public/' + dir)
}

if (process.env.SKIP_SYNC_VERIFY !== '1') {
  const { spawnSync } = await import('node:child_process')
  const verify = spawnSync(
    'npx',
    ['tsx', path.join(path.dirname(fileURLToPath(import.meta.url)), 'studio-sync-verify.mts')],
    { stdio: 'inherit', cwd: path.join(root, 'backend'), shell: true },
  )
  if (verify.status !== 0) process.exit(verify.status ?? 1)
}