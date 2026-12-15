import { jsonError, jsonOk } from '@/lib/api-response'
import { resolveStudentFromRequest } from '@/lib/academy-request'
import { GIFT_VOUCHERS_COLLECTION } from '@/lib/constants'
import { decryptGiftPageToken } from '@/lib/gift-code-cipher'
import { buildGiftPageUrl } from '@/services/gift-notifications'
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
        purchased: purchased.docs.map((v) => {
          // If automatic delivery did not succeed, the buyer can hand the (secret) link over themselves.
          // The redemption code itself is never returned here.
          const needsManualShare =
            v.status === 'issued' &&
            (v.whatsappStatus === 'failed' ||
              v.whatsappStatus === 'not_configured' ||
              v.whatsappStatus === 'skipped')
          const token = needsManualShare ? decryptGiftPageToken(v.giftTokenCipher) : null
          return {
            id: v.id,
            status: v.status,
            fulfillmentMode: v.fulfillmentMode,
            issuedAt: v.issuedAt ?? null,
            recipientEmail: null,
            giftMessage: null,
            codeSuffix: v.codeSuffix,
            giftReference: v.giftReference ?? null,
            recipientName: v.recipientName ?? null,
            whatsappStatus: v.whatsappStatus ?? null,
            giftOpenedAt: v.giftOpenedAt ?? null,
            couponRevealedAt: v.couponRevealedAt ?? null,
            shareUrl: token ? buildGiftPageUrl(token) : null,
          }
        }),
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