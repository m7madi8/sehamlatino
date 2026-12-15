/**
 * Local static host mirroring Vercel rewrite: site root → seham-studio/
 */
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const staticRoot = path.resolve(__dirname, '../../../seham-studio')
const port = Number(process.env.PHASE0_STATIC_PORT ?? 3333)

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
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon',
}

function resolveStatic(urlPath: string): string | null {
  const cleaned = decodeURIComponent(urlPath.split('?')[0])
  let rel = cleaned.replace(/^\//, '')
  if (rel.endsWith('/')) rel += 'index.html'

  const candidates = [
    path.join(staticRoot, rel),
    path.join(staticRoot, rel, 'index.html'),
    rel && !rel.endsWith('.html') ? path.join(staticRoot, `${rel}.html`) : '',
  ].filter(Boolean)

  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate
  }
  if (cleaned === '/' || cleaned === '') return path.join(staticRoot, 'index.html')
  return null
}

const server = createServer((req, res) => {
  const url = req.url || '/'
  if (url.startsWith('/api/')) {
    res.statusCode = 502
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.end('Academy API not available in Phase 0 static baseline host')
    return
  }

  const file = resolveStatic(url)
  const serve404 = () => {
    const fallback = path.join(staticRoot, '404.html')
    if (existsSync(fallback)) {
      res.statusCode = 404
      res.setHeader('Content-Type', MIME['.html'])
      createReadStream(fallback).pipe(res)
      return
    }
    res.statusCode = 404
    res.end('Not found')
  }

  if (!file) {
    serve404()
    return
  }

  const ext = path.extname(file).toLowerCase()
  res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream')
  res.setHeader('Cache-Control', ext === '.html' ? 'no-cache' : 'public, max-age=60')
  createReadStream(file).pipe(res)
})

server.listen(port, '127.0.0.1', () => {
  console.log(`[phase0-static] ${staticRoot}`)
  console.log(`[phase0-static] http://127.0.0.1:${port}`)
})