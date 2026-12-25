import { jsonError, jsonOk } from '@/lib/api-response'
import { resolveStudentFromRequest } from '@/lib/academy-request'
import { isDisplayCurrency } from '@/lib/catalog-currency'
import { isOriginAllowed } from '@/lib/request-security'
import { attachHostedCheckoutToOrder } from '@/services/checkout-hosted-payment'
import {
  assertCheckoutEligibility,
  createCheckoutOrder,
  rejectClientTamperedPricing,
  type CheckoutResult,
} from '@/services/checkout'
import { CommerceError } from '@/services/commerce-errors'
import { EntitlementError, assertActiveStudent } from '@/services/entitlement'
import { assertPaymentProviderAvailable } from '@/services/payment-provider'
import {
  formatCheckoutReturnLocaleCookie,
  parseCheckoutReturnLocale,
} from '@/lib/checkout-return-locale'
import { getEnv } from '@/lib/env'
import { isPromoCodeInput, normalizePromoCode } from '@/lib/promo-code'
import { getPayloadInstance } from '@/lib/payload-proxy'
import { assertPromoCodesAcceptingCheckout } from '@/lib/promo-system-guard'
import { checkoutWithPromo } from '@/services/promo-checkout'

export const dynamic = 'force-dynamic'
const PRIVATE_CACHE = 'private, no-store, max-age=0'

export async function POST(request: Request) {
  if (!isOriginAllowed(request)) {
    return jsonError('Origin not allowed.', 403, 'cors_forbidden')
  }

  if (process.env.ALLOW_LEGACY_DIRECT_CHECKOUT !== 'true') {
    return jsonError(
      'Course checkout requires staff approval. Submit a registration request from the website.',
      409,
      'registration_required',
    )
  }

  const idempotencyKey = request.headers.get('Idempotency-Key')?.trim()
  if (!idempotencyKey) {
    return jsonError('Idempotency-Key header is required.', 400, 'idempotency_required')
  }

  const body = (await request.json().catch(() => ({}))) as {
    courseSlug?: string
    currency?: string
    returnLocale?: string
    promoCode?: string
    amountMinor?: number
    totalMinor?: number
  }

  if (body.amountMinor !== undefined || body.totalMinor !== undefined) {
    try {
      await rejectClientTamperedPricing(body.amountMinor ?? body.totalMinor, {} as never)
    } catch (err) {
      if (err instanceof CommerceError) {
        return jsonError(err.message, err.status, err.code)
      }
      throw err
    }
  }

  const courseSlug = body.courseSlug?.trim().toLowerCase()
  const currency = body.currency?.trim().toUpperCase()
  if (!courseSlug || !currency || !isDisplayCurrency(currency)) {
    return jsonError('Invalid checkout request.', 400, 'validation_error')
  }

  const payload = await getPayloadInstance()

  try {
    const student = await resolveStudentFromRequest(payload, request)
    const active = await assertActiveStudent(student)

    const returnLocale = parseCheckoutReturnLocale(body.returnLocale)
    const promoCode = isPromoCodeInput(body.promoCode) ? normalizePromoCode(body.promoCode) : ''

    if (promoCode) {
      assertPromoCodesAcceptingCheckout()
      const redeemed = await checkoutWithPromo(payload, active, {
        courseSlug,
        currency,
        promoCode,
        idempotencyKey,
        checkoutLocale: returnLocale,
      })

      let checkoutUrl = redeemed.checkoutUrl
      let paymentProvider = redeemed.paymentProvider
      let checkoutAvailable = redeemed.checkoutAvailable

      if (!redeemed.paymentSettled) {
        assertPaymentProviderAvailable()
        const pendingCheckout: CheckoutResult = {
          orderReference: redeemed.orderReference,
          orderStatus: 'pending',
          paymentStatus: 'unpaid',
          fulfillmentStatus: 'unfulfilled',
          currency: redeemed.currency,
          totalMinor: redeemed.totalMinor,
          expiresAt: redeemed.expiresAt,
          paymentProvider: redeemed.paymentProvider,
          checkoutAvailable: redeemed.checkoutAvailable,
        }
        const hosted = await attachHostedCheckoutToOrder(payload, active, pendingCheckout)
        checkoutUrl = hosted.checkoutUrl
        paymentProvider = hosted.paymentProvider
        checkoutAvailable = hosted.checkoutAvailable
      }

      const response = jsonOk(
        {
          orderReference: redeemed.orderReference,
          orderStatus: redeemed.orderStatus,
          paymentStatus: redeemed.paymentStatus,
          fulfillmentStatus: redeemed.fulfillmentStatus,
          currency: redeemed.currency,
          totalMinor: redeemed.totalMinor,
          discountMinor: redeemed.discountMinor,
          expiresAt: redeemed.expiresAt,
          paymentProvider,
          checkoutAvailable,
          paymentSettled: redeemed.paymentSettled,
          checkoutUrl,
        },
        200,
        { 'Cache-Control': PRIVATE_CACHE },
      )
      response.headers.append(
        'Set-Cookie',
        formatCheckoutReturnLocaleCookie(returnLocale, getEnv()),
      )
      return response
    }

    await assertCheckoutEligibility(payload, active.id, { courseSlug, currency })
    assertPaymentProviderAvailable()

    const checkout = await createCheckoutOrder(payload, active, {
      courseSlug,
      currency,
      idempotencyKey,
      checkoutLocale: returnLocale,
    })

    const hosted = await attachHostedCheckoutToOrder(payload, active, checkout)

    const response = jsonOk(
      {
        orderReference: hosted.orderReference,
        orderStatus: hosted.orderStatus,
        paymentStatus: hosted.paymentStatus,
        fulfillmentStatus: hosted.fulfillmentStatus,
        currency: hosted.currency,
        totalMinor: hosted.totalMinor,
        expiresAt: hosted.expiresAt,
        paymentProvider: hosted.paymentProvider,
        checkoutAvailable: hosted.checkoutAvailable,
        checkoutUrl: hosted.checkoutUrl,
      },
      200,
      { 'Cache-Control': PRIVATE_CACHE },
    )
    response.headers.append(
      'Set-Cookie',
      formatCheckoutReturnLocaleCookie(returnLocale, getEnv()),
    )
    return response
  } catch (err) {
    if (err instanceof EntitlementError) {
      const res = jsonError(err.message, err.status, err.code)
      res.headers.set('Cache-Control', PRIVATE_CACHE)
      return res
    }
    if (err instanceof CommerceError) {
      const res = jsonError(err.message, err.status, err.code, err.details)
      res.headers.set('Cache-Control', PRIVATE_CACHE)
      return res
    }
    throw err
  }
}