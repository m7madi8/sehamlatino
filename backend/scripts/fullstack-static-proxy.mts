/**
 * Serves seham-studio/ and proxies /api/* to the Academy backend (same-origin for cookies + CSRF).
 *
 * PowerShell:
 *   $env:FRONTEND_URL="http://127.0.0.1:3200"
 *   npm run dev:fullstack
 */
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer, request as httpRequest } from 'node:http'
import path from 'node:path'

import { assertPortFree } from './e2e-port.ts'

const backendRoot = path.resolve(import.meta.dirname, '..')
const staticRoot = path.resolve(backendRoot, '..', 'seham-studio')
const port = Number(process.env.FULLSTACK_PORT ?? 3200)
const apiTarget = (process.env.BACKEND_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '')

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
}

function resolveStatic(urlPath: string): string | null {
  const cleaned = decodeURIComponent(urlPath.split('?')[0])
  const rel = cleaned.replace(/^\//, '')
  const candidates = [
    path.join(staticRoot, rel),
    path.join(staticRoot, rel, 'index.html'),
    path.join(staticRoot, `${rel}.html`),
  ]
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate
  }
  if (rel === '' || rel === '/') return path.join(staticRoot, 'index.html')
  return null
}

function proxy(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) {
  const target = new URL(req.url || '/', apiTarget)
  const headers = { ...req.headers, host: new URL(apiTarget).host }
  const upstream = httpRequest(
    {
      method: req.method,
      hostname: target.hostname,
      port: target.port || (target.protocol === 'https:' ? 443 : 80),
      path: target.pathname + target.search,
      headers,
    },
    (pres) => {
      const headers = { ...pres.headers }
      delete headers['transfer-encoding']
      res.writeHead(pres.statusCode || 502, headers)
      pres.pipe(res)
    },
  )
  upstream.on('error', () => {
    res.statusCode = 502
    res.end('Bad gateway')
  })
  req.pipe(upstream)
}

await assertPortFree('127.0.0.1', port, 'Fullstack static proxy')

const server = createServer((req, res) => {
  const url = req.url || '/'
  if (url.startsWith('/api/')) {
    proxy(req, res)
    return
  }
  const file = resolveStatic(url)
  if (!file) {
    res.statusCode = 404
    res.end('Not found')
    return
  }
  const ext = path.extname(file).toLowerCase()
  res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream')
  res.setHeader('Cache-Control', ext === '.html' ? 'no-cache' : 'public, max-age=60')
  createReadStream(file).pipe(res)
})

server.listen(port, '127.0.0.1', () => {
  console.log(`[fullstack] static ${staticRoot}`)
  console.log(`[fullstack] proxy /api -> ${apiTarget}`)
  console.log(`[fullstack] http://127.0.0.1:${port}`)
})