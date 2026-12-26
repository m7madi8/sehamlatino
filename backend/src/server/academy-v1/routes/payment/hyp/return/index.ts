import { readCheckoutReturnLocaleFromCookie } from '@/lib/checkout-return-locale'
import { getEnv } from '@/lib/env'
import { buildHypReturnFrontendUrl } from '@/lib/hyp-return-routing'
import { confirmHypPaymentReturn } from '@/services/hyp-return-confirmation'
import { extractRedirectQueryFromUrl, logHypPaymentEvent, readRedirectOrderRef } from '@/services/hyp'
import { getPayloadInstance } from '@/lib/payload-proxy'

export const dynamic = 'force-dynamic'

async function buildFrontendReturnUrl(
  result: Awaited<ReturnType<typeof confirmHypPaymentReturn>>,
  request: Request,
  payload: Awaited<ReturnType<typeof getPayloadInstance>>,
): Promise<string> {
  const frontend = getEnv().FRONTEND_URL.replace(/\/+$/, '')
  const cookieLocale = readCheckoutReturnLocaleFromCookie(request.headers.get('cookie'))
  return buildHypReturnFrontendUrl(payload, frontend, result, cookieLocale)
}

/**
 * Hyp Pay success redirect — VERIFY on server before trusting payment state.
 * Register this URL (or HYP_RETURN_URL) in Hyp Portal.
 */
export async function GET(request: Request) {
  const rawQuery = extractRedirectQueryFromUrl(request.url)
  const ref = readRedirectOrderRef(rawQuery)

  logHypPaymentEvent('return_invoked', {
    queryLength: rawQuery.length,
    orderReference: ref.orderReference,
    hasHypTransactionId: ref.hasHypTransactionId,
  })

  const payload = await getPayloadInstance()

  if (!rawQuery) {
    const location = await buildFrontendReturnUrl(
      {
        ok: false,
        paid: false,
        pending: false,
        declined: false,
        invalid: true,
        code: 'MISSING_QUERY',
        orderReference: null,
        hypTransactionId: null,
      },
      request,
      payload,
    )
    return Response.redirect(new URL(location), 302)
  }
  let result
  try {
    result = await confirmHypPaymentReturn(payload, rawQuery)
  } catch (err) {
    logHypPaymentEvent('return_handler_error', {
      orderReference: ref.orderReference,
      message: err instanceof Error ? err.message : 'handler_failed',
    })
    const location = await buildFrontendReturnUrl(
      {
        ok: false,
        paid: false,
        pending: false,
        declined: false,
        invalid: true,
        code: 'HANDLER_ERROR',
        orderReference: ref.orderReference,
        hypTransactionId: null,
      },
      request,
      payload,
    )
    return Response.redirect(new URL(location), 302)
  }

  logHypPaymentEvent('return_processed', {
    orderReference: result.orderReference,
    paid: result.paid,
    pending: result.pending,
    declined: result.declined,
    invalid: result.invalid,
    code: result.code,
  })

  const location = await buildFrontendReturnUrl(result, request, payload)
  const headers = new Headers({
    Location: location,
    'Cache-Control': 'no-store',
  })
  return new Response(null, { status: 302, headers })
}