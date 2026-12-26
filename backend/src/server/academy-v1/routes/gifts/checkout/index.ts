import { jsonError, jsonOk } from '@/lib/api-response'
import { resolveStudentFromRequest } from '@/lib/academy-request'
import { isDisplayCurrency } from '@/lib/catalog-currency'
import {
  formatCheckoutReturnLocaleCookie,
  parseCheckoutReturnLocale,
} from '@/lib/checkout-return-locale'
import { getEnv } from '@/lib/env'
import { isValidEmail, normalizeEmail } from '@/lib/normalize-email'
import { getPayloadInstance } from '@/lib/payload-proxy'
import { checkPgRateLimit, studentActionRateLimitKey } from '@/lib/rate-limit-pg'
import { isOriginAllowed } from '@/lib/request-security'
import { rejectClientTamperedPricing } from '@/services/checkout'
import { attachHostedCheckoutToOrder } from '@/services/checkout-hosted-payment'
import { CommerceError } from '@/services/commerce-errors'
import { rejectPromoOnGiftCheckout } from '@/services/promo-eligibility'
import { EntitlementError, assertActiveStudent } from '@/services/entitlement'
import { createGiftCheckout, previewGiftCheckoutPromo } from '@/services/gift-checkout'
import type { Student } from '@/payload-types'

export const dynamic = 'force-dynamic'
const PRIVATE_CACHE = 'private, no-store, max-age=0'

type GiftCheckoutRequestBody = {
  giftSlug?: string
  currency?: string
  deliveryChannel?: string
  senderName?: string
  senderEmail?: string
  senderWhatsAppCountryCode?: string
  senderWhatsAppNationalNumber?: string
  senderWhatsAppCountry?: string
  recipientName?: string
  recipientWhatsAppCountryCode?: string
  recipientWhatsAppNationalNumber?: string
  recipientWhatsAppCountry?: string
  recipientEmail?: string
  giftMessage?: string
  returnLocale?: string
  checkoutLocale?: string
  promoCode?: string
  intent?: string
  amountMinor?: number
  totalMinor?: number
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function clientIp(request: Request): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown'
  )
}

function guestGiftRateLimitKey(request: Request, senderEmail: string): string {
  const email = isValidEmail(senderEmail) ? normalizeEmail(senderEmail) : 'unknown'
  return `gift_checkout:guest:${clientIp(request)}:${email}`
}

export async function POST(request: Request) {
  if (!isOriginAllowed(request)) {
    return jsonError('Origin not allowed.', 403, 'cors_forbidden')
  }

  const body = (await request.json().catch(() => ({}))) as GiftCheckoutRequestBody
  const previewOnly = body.intent === 'promo_preview'

  const idempotencyKey = request.headers.get('Idempotency-Key')?.trim()
  if (!previewOnly && !idempotencyKey) {
    return jsonError('Idempotency-Key header is required.', 400, 'idempotency_required')
  }

  try {
    rejectPromoOnGiftCheckout(body.promoCode)
  } catch (err) {
    if (err instanceof CommerceError) return jsonError(err.message, err.status, err.code)
    throw err
  }

  if (body.amountMinor !== undefined || body.totalMinor !== undefined) {
    try {
      await rejectClientTamperedPricing(body.amountMinor ?? body.totalMinor, {} as never)
    } catch (err) {
      if (err instanceof CommerceError) return jsonError(err.message, err.status, err.code)
      throw err
    }
  }

  const giftSlug = asString(body.giftSlug).trim().toLowerCase()
  const currency = asString(body.currency).trim().toUpperCase()
  if (!giftSlug || !currency || !isDisplayCurrency(currency)) {
    return jsonError('Invalid gift checkout request.', 400, 'validation_error')
  }

  const payload = await getPayloadInstance()

  try {
    const session = await resolveStudentFromRequest(payload, request)
    let active: Student | null = null
    if (session) {
      active = await assertActiveStudent(session)
    }

    const rate = await checkPgRateLimit(
      active
        ? studentActionRateLimitKey(active.id, 'gift_checkout')
        : guestGiftRateLimitKey(request, asString(body.senderEmail)),
      15,
      10 * 60 * 1000,
    )
    if (!rate.allowed) {
      return Response.json(
        { error: 'Too many checkout attempts. Please wait and try again.', code: 'rate_limited' },
        {
          status: 429,
          headers: {
            'Cache-Control': 'no-store',
            'Retry-After': String(rate.retryAfterSec ?? 60),
          },
        },
      )
    }

    const returnLocale = parseCheckoutReturnLocale(body.returnLocale ?? body.checkoutLocale)

    if (previewOnly) {
      const preview = await previewGiftCheckoutPromo(payload, active, {
        giftSlug,
        currency,
        promoCode: body.promoCode,
      })
      return jsonOk(preview, 200, { 'Cache-Control': PRIVATE_CACHE })
    }

    // Gift checkout does not require a student session. Sender identity comes from the form.
    const checkout = await createGiftCheckout(payload, active, {
      giftSlug,
      currency,
      deliveryChannel: asString(body.deliveryChannel) as 'email' | 'whatsapp',
      senderName: asString(body.senderName),
      senderEmail: asString(body.senderEmail),
      senderWhatsAppCountryCode: asString(body.senderWhatsAppCountryCode),
      senderWhatsAppNationalNumber: asString(body.senderWhatsAppNationalNumber),
      senderWhatsAppCountry: asString(body.senderWhatsAppCountry) || undefined,
      recipientName: asString(body.recipientName),
      recipientWhatsAppCountryCode: asString(body.recipientWhatsAppCountryCode),
      recipientWhatsAppNationalNumber: asString(body.recipientWhatsAppNationalNumber),
      recipientWhatsAppCountry: asString(body.recipientWhatsAppCountry) || undefined,
      recipientEmail: asString(body.recipientEmail) || undefined,
      giftMessage: asString(body.giftMessage) || undefined,
      checkoutLocale: returnLocale,
      idempotencyKey: idempotencyKey!,
      promoCode: body.promoCode,
    })

    const hosted = await attachHostedCheckoutToOrder(payload, active, checkout)

    const response = jsonOk(
      {
        url: hosted.checkoutUrl,
        checkoutUrl: hosted.checkoutUrl,
        orderReference: hosted.orderReference,
        orderStatus: hosted.orderStatus,
        paymentStatus: hosted.paymentStatus,
        fulfillmentStatus: hosted.fulfillmentStatus,
        currency: hosted.currency,
        subtotalMinor: checkout.subtotalMinor,
        discountMinor: checkout.discountMinor,
        totalMinor: hosted.totalMinor,
        expiresAt: hosted.expiresAt,
        paymentProvider: hosted.paymentProvider,
        checkoutAvailable: hosted.checkoutAvailable,
      },
      200,
      { 'Cache-Control': PRIVATE_CACHE },
    )
    response.headers.append('Set-Cookie', formatCheckoutReturnLocaleCookie(returnLocale, getEnv()))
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
