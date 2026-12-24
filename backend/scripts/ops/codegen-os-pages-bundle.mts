/**
 * Copy OS App Router pages into academy-os/page-modules and emit registry.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const osApp = path.join(backendRoot, 'src/app/(academy-os)/os')
const modulesRoot = path.join(backendRoot, 'src/academy-os/page-modules')
const registryPath = path.join(backendRoot, 'src/academy-os/os-page-registry.generated.ts')

function walkPages(dir: string, base = ''): string[] {
  const out: string[] = []
  for (const name of fs.readdirSync(dir)) {
    if (name === 'api' || name.startsWith('[[')) continue
    const full = path.join(dir, name)
    const st = fs.statSync(full)
    if (st.isDirectory()) {
      out.push(...walkPages(full, base ? `${base}/${name}` : name))
      continue
    }
    if (name === 'page.tsx') out.push(base)
  }
  return out
}

function segmentPattern(routeKey: string): string[] {
  if (!routeKey) return []
  return routeKey.split('/').map((part) => {
    if (part.startsWith('[') && part.endsWith(']')) return `:${part.slice(1, -1)}`
    return part === '(console)' ? null : part
  }).filter(Boolean) as string[]
}

function moduleImportKey(routeKey: string): string {
  return routeKey.replace(/\(console\)\/?/g, '').replace(/\//g, '__').replace(/\[|\]/g, '') || '_root'
}

function main(): void {
  const keys = walkPages(osApp).sort()
  fs.rmSync(modulesRoot, { recursive: true, force: true })

  fs.mkdirSync(modulesRoot, { recursive: true })

  for (const key of keys) {
    const srcFile = path.join(osApp, key, 'page.tsx')
    const modKey = moduleImportKey(key)
    const destFile = path.join(modulesRoot, `${modKey}.tsx`)
    const content = fs.readFileSync(srcFile, 'utf8')
    fs.writeFileSync(destFile, content, 'utf8')
  }

  const entries = keys.map((key) => {
    const pattern = segmentPattern(key)
    const modKey = moduleImportKey(key)
    return `  { pattern: ${JSON.stringify(pattern)}, load: () => import('./page-modules/${modKey}') },`
  })

  fs.writeFileSync(
    registryPath,
    `/* eslint-disable */
import type { ComponentType } from 'react'

export type OsPageProps = {
  params: Promise<Record<string, string>>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export const osPageRegistry = [
${entries.join('\n')}
] as const
`,
    'utf8',
  )
  console.log(`codegen: ${keys.length} os pages -> page-modules`)
}

main()