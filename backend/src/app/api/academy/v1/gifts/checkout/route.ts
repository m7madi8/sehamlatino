import { jsonError } from '@/lib/api-response'
import { resolveStudentFromRequest } from '@/lib/academy-request'
import { isDisplayCurrency } from '@/lib/catalog-currency'
import { isOriginAllowed } from '@/lib/request-security'
import { assertGiftCheckoutEligibility } from '@/services/gift-checkout'
import { CommerceError } from '@/services/commerce-errors'
import { EntitlementError, assertActiveStudent } from '@/services/entitlement'
import { rejectClientTamperedPricing } from '@/services/checkout'
import { getPayloadInstance } from '@/lib/payload-proxy'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  if (!isOriginAllowed(request)) {
    return jsonError('Origin not allowed.', 403, 'cors_forbidden')
  }

  const idempotencyKey = request.headers.get('Idempotency-Key')?.trim()
  if (!idempotencyKey) {
    return jsonError('Idempotency-Key header is required.', 400, 'idempotency_required')
  }

  const body = (await request.json().catch(() => ({}))) as {
    giftSlug?: string
    currency?: string
    amountMinor?: number
    recipientName?: string
    recipientEmail?: string
    giftMessage?: string
  }

  if (body.amountMinor !== undefined) {
    try {
      await rejectClientTamperedPricing(body.amountMinor, {} as never)
    } catch (err) {
      if (err instanceof CommerceError) return jsonError(err.message, err.status, err.code)
      throw err
    }
  }

  const giftSlug = body.giftSlug?.trim().toLowerCase()
  const currency = body.currency?.trim().toUpperCase()
  if (!giftSlug || !currency || !isDisplayCurrency(currency)) {
    return jsonError('Invalid gift checkout request.', 400, 'validation_error')
  }

  const payload = await getPayloadInstance()
  try {
    const student = await resolveStudentFromRequest(payload, request)
    await assertActiveStudent(student)
    await assertGiftCheckoutEligibility(payload, giftSlug, currency)
  } catch (err) {
    if (err instanceof EntitlementError) return jsonError(err.message, err.status, err.code)
    if (err instanceof CommerceError) return jsonError(err.message, err.status, err.code)
    throw err
  }

  return jsonError('Unreachable.', 500, 'unexpected')
}