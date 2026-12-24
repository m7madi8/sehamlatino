/**
 * Mirror os/api route handlers into src/server/os-api/routes/
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const appApi = path.join(backendRoot, 'src/app/(academy-os)/os/api')
const routesRoot = path.join(backendRoot, 'src/server/os-api/routes')
const registryPath = path.join(backendRoot, 'src/server/os-api/route-registry.generated.ts')

function walkRouteFiles(dir: string, base = ''): string[] {
  const out: string[] = []
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    const st = fs.statSync(full)
    if (st.isDirectory()) {
      out.push(...walkRouteFiles(full, base ? `${base}/${name}` : name))
      continue
    }
    if (name === 'route.ts') out.push(base)
  }
  return out
}

function segmentPattern(routeKey: string): string[] {
  if (!routeKey) return []
  return routeKey.split('/').map((part) => part)
}

function main(): void {
  const keys = walkRouteFiles(appApi).sort()
  fs.rmSync(routesRoot, { recursive: true, force: true })

  for (const key of keys) {
    const srcFile = path.join(appApi, key, 'route.ts')
    const destDir = path.join(routesRoot, key)
    fs.mkdirSync(destDir, { recursive: true })
    fs.writeFileSync(path.join(destDir, 'index.ts'), fs.readFileSync(srcFile, 'utf8'), 'utf8')
  }

  const entries = keys.map((key) => {
    const pattern = segmentPattern(key)
    return `  { pattern: ${JSON.stringify(pattern)}, load: () => import('./routes/${key}') },`
  })

  fs.writeFileSync(
    registryPath,
    `/* eslint-disable */
export const osApiRouteRegistry = [
${entries.join('\n')}
] as const
`,
    'utf8',
  )
  console.log(`codegen: ${keys.length} os api routes`)
}

main()