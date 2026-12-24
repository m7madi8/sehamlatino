import { jsonError, jsonOk } from '@/lib/api-response'
import { resolveStudentFromRequest } from '@/lib/academy-request'
import { ORDERS_COLLECTION } from '@/lib/constants'
import { toStudentOrderSummary } from '@/lib/order-dto'
import { resolveStudentOrderPaymentState } from '@/lib/student-order-payment-state'
import { EntitlementError, assertActiveStudent } from '@/services/entitlement'
import { getPayloadInstance } from '@/lib/payload-proxy'

export const dynamic = 'force-dynamic'
const PRIVATE_CACHE = 'private, no-store, max-age=0'

type Params = { params: Promise<{ reference: string }> }

export async function GET(request: Request, { params }: Params) {
  const { reference } = await params
  const payload = await getPayloadInstance()

  try {
    const student = await resolveStudentFromRequest(payload, request)
    await assertActiveStudent(student)

    const found = await payload.find({
      collection: ORDERS_COLLECTION,
      where: {
        and: [{ orderReference: { equals: reference } }, { student: { equals: student!.id } }],
      },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })

    const order = found.docs[0]
    if (!order) {
      return jsonError('Order not found.', 404, 'not_found')
    }

    const paymentState = await resolveStudentOrderPaymentState(payload, order)
    return jsonOk({ order: toStudentOrderSummary(order, paymentState) }, 200, {
      'Cache-Control': PRIVATE_CACHE,
    })
  } catch (err) {
    if (err instanceof EntitlementError) {
      const res = jsonError(err.message, err.status, err.code)
      res.headers.set('Cache-Control', PRIVATE_CACHE)
      return res
    }
    throw err
  }
}