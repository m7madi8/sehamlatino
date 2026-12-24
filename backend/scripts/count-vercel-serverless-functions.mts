/**
 * Count Next.js server outputs that become Vercel Serverless Functions (approximation).
 * Run after `next build` from backend/.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const serverApp = path.join(backendRoot, '.next/server/app')

function walk(dir: string, name: string, acc: string[]): void {
  if (!fs.existsSync(dir)) return
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, entry.name, acc)
    else if (entry.name === name) acc.push(full)
  }
}

const routes: string[] = []
const pages: string[] = []
walk(serverApp, 'route.js', routes)
walk(serverApp, 'page.js', pages)

console.log(
  JSON.stringify(
    {
      routeHandlers: routes.length,
      pages: pages.length,
      total: routes.length + pages.length,
    },
    null,
    2,
  ),
)