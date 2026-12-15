import {
  checkoutPagePath,
  readCheckoutReturnLocaleFromCookie,
} from '@/lib/checkout-return-locale'
import { getEnv } from '@/lib/env'
import { confirmHypPaymentReturn } from '@/services/hyp-return-confirmation'
import { extractRedirectQueryFromUrl, logHypPaymentEvent, readRedirectOrderRef } from '@/services/hyp'
import { getPayloadInstance } from '@/lib/payload-proxy'

export const dynamic = 'force-dynamic'

function buildFrontendReturnUrl(
  result: Awaited<ReturnType<typeof confirmHypPaymentReturn>>,
  request: Request,
): string {
  const frontend = getEnv().FRONTEND_URL.replace(/\/+$/, '')
  const locale = readCheckoutReturnLocaleFromCookie(request.headers.get('cookie'))
  const qs = new URLSearchParams()
  if (result.orderReference) qs.set('order', result.orderReference)
  if (result.paid) qs.set('payment', 'success')
  else if (result.pending) qs.set('payment', 'pending')
  else if (result.declined) qs.set('payment', 'failed')
  else if (result.code === 'ORDER_EXPIRED_PAYMENT_RECEIVED' || result.code === 'SETTLEMENT_INCONSISTENT') {
    qs.set('payment', 'pending')
  } else if (result.invalid) qs.set('payment', 'invalid')
  else qs.set('payment', 'error')
  return `${frontend}${checkoutPagePath(locale)}?${qs.toString()}`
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

  if (!rawQuery) {
    return Response.redirect(new URL(buildFrontendReturnUrl({
      ok: false,
      paid: false,
      pending: false,
      declined: false,
      invalid: true,
      code: 'MISSING_QUERY',
      orderReference: null,
      hypTransactionId: null,
    }, request)), 302)
  }

  const payload = await getPayloadInstance()
  let result
  try {
    result = await confirmHypPaymentReturn(payload, rawQuery)
  } catch (err) {
    logHypPaymentEvent('return_handler_error', {
      orderReference: ref.orderReference,
      message: err instanceof Error ? err.message : 'handler_failed',
    })
    return Response.redirect(
      new URL(
        buildFrontendReturnUrl({
          ok: false,
          paid: false,
          pending: false,
          declined: false,
          invalid: true,
          code: 'HANDLER_ERROR',
          orderReference: ref.orderReference,
          hypTransactionId: null,
        }, request),
      ),
      302,
    )
  }

  logHypPaymentEvent('return_processed', {
    orderReference: result.orderReference,
    paid: result.paid,
    pending: result.pending,
    declined: result.declined,
    invalid: result.invalid,
    code: result.code,
  })

  const headers = new Headers({
    Location: buildFrontendReturnUrl(result, request),
    'Cache-Control': 'no-store',
  })
  return new Response(null, { status: 302, headers })
}