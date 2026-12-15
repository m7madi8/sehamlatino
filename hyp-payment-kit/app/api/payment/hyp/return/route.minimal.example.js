import { confirmHypPayFromRedirect } from '@/lib/commerce/payment';
import { extractRedirectQueryFromUrl } from '@/lib/commerce/payment/hyp-pay/redirect';
import { siteUrlFromRequest } from '@/lib/commerce/orders';

/** Simpler return handler — redirects to /payment/thanks or ?payment=failed */
export async function GET(request) {
  const rawQuery = extractRedirectQueryFromUrl(request.url);
  if (!rawQuery) {
    return Response.redirect(new URL('/?payment=invalid', request.url), 302);
  }

  let result;
  try {
    result = await confirmHypPayFromRedirect(rawQuery);
  } catch {
    return Response.redirect(new URL('/?payment=error', request.url), 302);
  }

  const origin = siteUrlFromRequest(request);
  if (result.paid && result.orderId) {
    return Response.redirect(`${origin}/payment/thanks?order=${encodeURIComponent(result.orderId)}`, 302);
  }
  return Response.redirect(`${origin}/?payment=failed`, 302);
}