/**
 * Fails when Next server output exceeds Vercel Hobby Serverless Function budget.
 * Run from backend/ after `next build` (or read .vercel/output/functions when present).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const repoRoot = path.resolve(backendRoot, '..')
const max = Number(process.env.HOBBY_MAX_SERVERLESS_FUNCTIONS ?? 12)

function walk(dir: string, name: string, acc: string[]): void {
  if (!fs.existsSync(dir)) return
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, name, acc)
    else if (entry.name === name) acc.push(full)
  }
}

let total = 0
const vercelFnDir = path.join(backendRoot, '..', '.vercel', 'output', 'functions')
if (fs.existsSync(vercelFnDir)) {
  total = fs.readdirSync(vercelFnDir, { withFileTypes: true }).filter((e) => e.isDirectory()).length
  console.log(`vercel output functions: ${total}`)
} else {
  const serverApp = path.join(backendRoot, '.next/server/app')
  const routes: string[] = []
  const pages: string[] = []
  walk(serverApp, 'route.js', routes)
  walk(serverApp, 'page.js', pages)
  total = routes.length + pages.length
  console.log(JSON.stringify({ routeHandlers: routes.length, pages: pages.length, total }, null, 2))
}

if (total > max) {
  console.error(`HOBBY LIMIT EXCEEDED: ${total} > ${max}`)
  process.exit(1)
}
console.log(`HOBBY OK: ${total} <= ${max}`)