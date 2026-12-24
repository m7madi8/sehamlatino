import { jsonError, jsonOk } from '@/lib/api-response'
import { resolveStudentFromRequest } from '@/lib/academy-request'
import { ORDERS_COLLECTION } from '@/lib/constants'
import { toStudentOrderSummary } from '@/lib/order-dto'
import { EntitlementError, assertActiveStudent } from '@/services/entitlement'
import { getPayloadInstance } from '@/lib/payload-proxy'

export const dynamic = 'force-dynamic'
const PRIVATE_CACHE = 'private, no-store, max-age=0'

export async function GET(request: Request) {
  const payload = await getPayloadInstance()
  try {
    const student = await resolveStudentFromRequest(payload, request)
    await assertActiveStudent(student)

    const orders = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { student: { equals: student!.id } },
      sort: '-createdAt',
      limit: 100,
      depth: 0,
      overrideAccess: true,
    })

    return jsonOk(
      { orders: orders.docs.map((order) => toStudentOrderSummary(order)) },
      200,
      { 'Cache-Control': PRIVATE_CACHE },
    )
  } catch (err) {
    if (err instanceof EntitlementError) {
      const res = jsonError(err.message, err.status, err.code)
      res.headers.set('Cache-Control', PRIVATE_CACHE)
      return res
    }
    throw err
  }
}