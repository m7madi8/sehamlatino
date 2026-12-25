import config from '@payload-config'
import { getPayload } from 'payload'

import { resolveRegistrationPaymentLink } from '@/lib/registration-payment-link'

export const dynamic = 'force-dynamic'
export const revalidate = 0

type RouteContext = { params: Promise<{ token: string }> }

export function unavailablePage(): Response {
  const html = `<!doctype html><html lang="ar"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>رابط الدفع غير متاح | Seham Latino</title><style>body{margin:0;background:#f6eee6;color:#2a0710;font:18px/1.7 system-ui,sans-serif;display:grid;min-height:100vh;place-items:center}.card{max-width:36rem;margin:1.5rem;padding:2.5rem;background:#fffaf5;border:1px solid #e8d9c9;text-align:center}h1{font-size:1.5rem}a{color:#70263c}</style><main class="card"><h1>رابط الدفع غير متاح</h1><p>قد يكون الرابط منتهي الصلاحية أو استُبدل، أو تم استلام الدفعة بالفعل.</p><hr><h1 lang="en">Payment link unavailable</h1><p lang="en">This link may have expired, been replaced, or the payment may already be complete.</p><p><a href="https://www.sehamlatino.co/">Seham Latino</a></p></main></html>`
  return new Response(html, { status: 410, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store, max-age=0', Pragma: 'no-cache', 'X-Robots-Tag': 'noindex, nofollow' } })
}

export function registrationPaymentLinkResponse(result: Awaited<ReturnType<typeof resolveRegistrationPaymentLink>>): Response {
  if (!result.ok) return unavailablePage()
  return new Response(null, {
    status: 302,
    headers: {
      Location: result.checkoutUrl,
      'Cache-Control': 'private, no-store, max-age=0',
      Pragma: 'no-cache',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  })
}

export async function GET(_request: Request, { params }: RouteContext): Promise<Response> {
  const { token } = await params
  try {
    const payload = await getPayload({ config })
    const result = await resolveRegistrationPaymentLink(payload, token)
    return registrationPaymentLinkResponse(result)
  } catch {
    return unavailablePage()
  }
}
