import { readFileSync } from 'node:fs'
import path from 'node:path'

const htmlPath = path.join(process.cwd(), 'src/gift-landing/seham-gift.exact.html')

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ token: string }> }

export async function GET(request: Request, { params }: Params) {
  const { token } = await params
  const locale = new URL(request.url).searchParams.get('lang') === 'en' ? 'en' : 'ar'
  const boot = `<script>window.__SEHAM_GIFT__=${JSON.stringify({ token, locale })}</script>`
  const html = readFileSync(htmlPath, 'utf8').replace('<body>', `<body>${boot}`)
  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
    },
  })
}
