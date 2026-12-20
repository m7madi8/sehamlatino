import type { Payload } from 'payload'

import type { DisplayCurrency } from '@/lib/catalog-currency'
import { GIFT_VOUCHERS_COLLECTION } from '@/lib/constants'
import { encryptGiftCode, encryptGiftPageToken } from '@/lib/gift-code-cipher'
import { generateGiftRedemptionCode, generateGiftReference } from '@/lib/gift-code'
import { GIFT_VOUCHER_VALIDITY_DAYS, type GiftFulfillmentMode } from '@/lib/gift-constants'
import { generateGiftPageToken } from '@/lib/gift-token'
import type { GiftVoucher } from '@/payload-types'

export type IssueGiftVoucherParams = {
  orderId: number
  orderReference: string
  giftProductId: number
  purchaserStudentId: number | null
  recipientName: string
  recipientWhatsappE164: string
  recipientEmail?: string | null
  senderName: string
  senderEmail: string
  message?: string | null
  currency: DisplayCurrency
  amountMinor: number
  fulfillmentMode: GiftFulfillmentMode
  now?: Date
}

export type IssueGiftVoucherResult = {
  voucherId: number
  giftReference: string | null
  /** True only for the call that actually created the voucher. */
  created: boolean
  /**
   * Plaintext secrets exist ONLY on the creating call. Hand them to the delivery layer and discard.
   * On idempotent replays these are null (the code is never re-issued or re-derived here).
   */
  giftPageTokenPlain: string | null
  redemptionCodePlain: string | null
}

const MAX_CREATE_ATTEMPTS = 3

async function findVoucherByOrder(payload: Payload, orderId: number): Promise<GiftVoucher | null> {
  const found = await payload.find({
    collection: GIFT_VOUCHERS_COLLECTION,
    where: { relatedOrder: { equals: orderId } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  return (found.docs[0] as GiftVoucher | undefined) ?? null
}

function replayResult(existing: GiftVoucher): IssueGiftVoucherResult {
  return {
    voucherId: existing.id,
    giftReference: existing.giftReference ?? null,
    created: false,
    giftPageTokenPlain: null,
    redemptionCodePlain: null,
  }
}

/**
 * Issues the gift voucher for a PAID order. Callers must have verified settlement first —
 * this function does not check payment state.
 *
 * Idempotent per order: a second call returns the existing voucher without creating a new code.
 * A partial unique index on `gift_vouchers.related_order_id` is the hard backstop for races.
 */
export async function issueGiftVoucherAfterPayment(
  payload: Payload,
  params: IssueGiftVoucherParams,
): Promise<IssueGiftVoucherResult> {
  const existing = await findVoucherByOrder(payload, params.orderId)
  if (existing) return replayResult(existing)

  const now = params.now ?? new Date()
  const expiresAt = new Date(now.getTime() + GIFT_VOUCHER_VALIDITY_DAYS * 24 * 60 * 60 * 1000)

  let lastError: unknown
  for (let attempt = 0; attempt < MAX_CREATE_ATTEMPTS; attempt += 1) {
    const code = generateGiftRedemptionCode()
    const token = generateGiftPageToken()
    const giftReference = generateGiftReference()

    try {
      const row = await payload.create({
        collection: GIFT_VOUCHERS_COLLECTION,
        data: {
          giftProduct: params.giftProductId,
          relatedOrder: params.orderId,
          purchaser: params.purchaserStudentId ?? undefined,
          recipientName: params.recipientName,
          recipientEmail: params.recipientEmail ?? undefined,
          giftMessage: params.message?.slice(0, 500) ?? undefined,
          codeHash: code.hash,
          codeSuffix: code.suffix,
          codeCipher: encryptGiftCode(code.plain),
          giftTokenHash: token.hash,
          giftTokenCipher: encryptGiftPageToken(token.plain),
          giftReference,
          senderName: params.senderName,
          senderEmail: params.senderEmail,
          recipientWhatsappE164: params.recipientWhatsappE164,
          whatsappStatus: 'pending',
          status: 'issued',
          issuedAt: now.toISOString(),
          expiresAt: expiresAt.toISOString(),
          fulfillmentMode: params.fulfillmentMode,
          coordinationStatus: 'pending',
          commercialSnapshot: {
            orderReference: params.orderReference,
            currency: params.currency,
            amountMinor: params.amountMinor,
            issuedFrom: 'paid_gift_order',
          },
        },
        overrideAccess: true,
      })

      return {
        voucherId: row.id,
        giftReference,
        created: true,
        giftPageTokenPlain: token.plain,
        redemptionCodePlain: code.plain,
      }
    } catch (err) {
      lastError = err
      // Concurrent winner (unique related_order) → return theirs. Otherwise retry with fresh secrets
      // (covers the astronomically unlikely gift_reference / token collision).
      const raced = await findVoucherByOrder(payload, params.orderId)
      if (raced) return replayResult(raced)
    }
  }

  throw lastError instanceof Error ? lastError : new Error('gift_voucher_issue_failed')
}
