/**
 * Merges production API reverse-proxy rewrites into vercel.json without activating a placeholder upstream.
 *
 * Usage:
 *   $env:ACADEMY_API_UPSTREAM="https://your-backend.example.com"
 *   npx tsx scripts/prepare-vercel-production.mts
 */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const repoRoot = path.resolve(import.meta.dirname, '..')
const vercelPath = path.join(repoRoot, 'vercel.json')

const upstream = (process.env.ACADEMY_API_UPSTREAM || '').trim().replace(/\/$/, '')
if (!upstream) {
  console.error('[vercel] Set ACADEMY_API_UPSTREAM to the verified backend origin (no trailing slash).')
  process.exit(1)
}

try {
  new URL(upstream)
} catch {
  console.error('[vercel] ACADEMY_API_UPSTREAM must be a valid absolute URL.')
  process.exit(1)
}

const base = JSON.parse(readFileSync(vercelPath, 'utf8')) as {
  rewrites?: Array<{ source: string; destination: string }>
  headers?: unknown
}

const apiRewrites = [
  { source: '/api/academy/:path*', destination: `${upstream}/api/academy/:path*` },
  { source: '/api/media/:path*', destination: `${upstream}/api/media/:path*` },
  { source: '/api/health', destination: `${upstream}/api/health` },
  { source: '/api/ready', destination: `${upstream}/api/ready` },
]

const staticRewrites = (base.rewrites ?? []).filter((r) => !r.source.startsWith('/api/'))

base.rewrites = [...apiRewrites, ...staticRewrites]

writeFileSync(vercelPath, `${JSON.stringify(base, null, 2)}\n`, 'utf8')
console.log(`[vercel] Wrote ${apiRewrites.length} API rewrites -> ${upstream}`)