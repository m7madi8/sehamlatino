import { jsonError, jsonOk } from '@/lib/api-response'
import { resolveStudentFromRequest } from '@/lib/academy-request'
import { GIFT_VOUCHERS_COLLECTION } from '@/lib/constants'
import { EntitlementError, assertActiveStudent } from '@/services/entitlement'
import { getPayloadInstance } from '@/lib/payload-proxy'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const payload = await getPayloadInstance()
  try {
    const student = await resolveStudentFromRequest(payload, request)
    await assertActiveStudent(student)

    const [purchased, redeemed] = await Promise.all([
      payload.find({
        collection: GIFT_VOUCHERS_COLLECTION,
        where: { purchaser: { equals: student!.id } },
        sort: '-createdAt',
        limit: 20,
        depth: 1,
        overrideAccess: true,
      }),
      payload.find({
        collection: GIFT_VOUCHERS_COLLECTION,
        where: { redeemedBy: { equals: student!.id } },
        sort: '-redeemedAt',
        limit: 20,
        depth: 1,
        overrideAccess: true,
      }),
    ])

    return jsonOk(
      {
        purchased: purchased.docs.map((v) => ({
          id: v.id,
          status: v.status,
          fulfillmentMode: v.fulfillmentMode,
          issuedAt: v.issuedAt ?? null,
          recipientEmail: null,
          giftMessage: null,
          codeSuffix: v.codeSuffix,
        })),
        redeemed: redeemed.docs.map((v) => ({
          id: v.id,
          status: v.status,
          fulfillmentMode: v.fulfillmentMode,
          redeemedAt: v.redeemedAt ?? null,
          product:
            typeof v.giftProduct === 'object' ? { slug: v.giftProduct.slug, title: v.giftProduct.title } : null,
        })),
      },
      200,
      { 'Cache-Control': 'private, no-store' },
    )
  } catch (err) {
    if (err instanceof EntitlementError) return jsonError(err.message, err.status, err.code)
    throw err
  }
}