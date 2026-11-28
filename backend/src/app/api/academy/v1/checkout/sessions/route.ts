import { jsonError, jsonOk } from '@/lib/api-response'
import { resolveStudentFromRequest } from '@/lib/academy-request'
import { isDisplayCurrency } from '@/lib/catalog-currency'
import { isOriginAllowed } from '@/lib/request-security'
import { assertCheckoutEligibility, createCheckoutOrder, rejectClientTamperedPricing } from '@/services/checkout'
import { CommerceError } from '@/services/commerce-errors'
import { EntitlementError, assertActiveStudent } from '@/services/entitlement'
import { assertPaymentProviderAvailable } from '@/services/payment-provider'
import { getPayloadInstance } from '@/lib/payload-proxy'

export const dynamic = 'force-dynamic'
const PRIVATE_CACHE = 'private, no-store, max-age=0'

export async function POST(request: Request) {
  if (!isOriginAllowed(request)) {
    return jsonError('Origin not allowed.', 403, 'cors_forbidden')
  }

  const idempotencyKey = request.headers.get('Idempotency-Key')?.trim()
  if (!idempotencyKey) {
    return jsonError('Idempotency-Key header is required.', 400, 'idempotency_required')
  }

  const body = (await request.json().catch(() => ({}))) as {
    courseSlug?: string
    currency?: string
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

    await assertCheckoutEligibility(payload, active.id, { courseSlug, currency })
    assertPaymentProviderAvailable()

    const checkout = await createCheckoutOrder(payload, active, {
      courseSlug,
      currency,
      idempotencyKey,
    })

    return jsonOk(
      {
        ...checkout,
        checkoutUrl: null,
      },
      200,
      { 'Cache-Control': PRIVATE_CACHE },
    )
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