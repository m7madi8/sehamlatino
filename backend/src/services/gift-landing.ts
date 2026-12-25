import { decryptGiftCode } from '@/lib/gift-code-cipher'
import { hashGiftPageToken, isWellFormedGiftPageToken } from '@/lib/gift-token'
import { formatMinorDisplay } from '@/lib/money-minor'
import { getPgPool } from '@/lib/pg-pool'

/**
 * Recipient-facing gift landing logic. Everything here is keyed by the secret page token (hashed),
 * never by voucher id, and the redemption code is only ever returned by `revealGiftCoupon`.
 */

export type GiftLandingState = 'invalid' | 'unpaid' | 'expired' | 'revoked' | 'already_redeemed' | 'ready'

export type GiftLandingDto =
  | { state: 'invalid' }
  | { state: 'unpaid' | 'expired' | 'revoked' | 'already_redeemed'; giftReference: string | null }
  | {
      state: 'ready'
      giftReference: string | null
      giftTitle: string
      giftType: string
      fulfillmentMode: string
      recipientName: string | null
      senderName: string | null
      giftMessage: string | null
      expiresAt: string | null
      opened: boolean
      revealed: boolean
    }

export class GiftLandingError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
  ) {
    super(message)
  }
}

type LandingRow = {
  id: number
  status: string
  expires_at: Date | null
  gift_token_hash: string
  code_cipher: string | null
  gift_reference: string | null
  recipient_name: string | null
  sender_name: string | null
  gift_message: string | null
  fulfillment_mode: string
  gift_page_opened_at: Date | null
  gift_opened_at: Date | null
  coupon_revealed_at: Date | null
  gift_type: string
  title: string
  commercial_snapshot: unknown
  gift_product_id: number | null
}

/** Shared projection; `$2` is the display locale (`ar` | `en`). */
const LANDING_SELECT = `SELECT gv.id,
            gv.status::text AS status,
            gv.expires_at,
            gv.gift_token_hash,
            gv.code_cipher,
            gv.gift_reference,
            gv.recipient_name,
            gv.sender_name,
            gv.gift_message,
            gv.fulfillment_mode::text AS fulfillment_mode,
            gv.gift_page_opened_at,
            gv.gift_opened_at,
            gv.coupon_revealed_at,
            gv.commercial_snapshot,
            gv.gift_product_id,
            gp.gift_type::text AS gift_type,
            COALESCE(l1.title, l2.title, gp.slug) AS title
     FROM gift_vouchers gv
     INNER JOIN gift_products gp ON gp.id = gv.gift_product_id
     LEFT JOIN gift_products_locales l1
       ON l1._parent_id = gp.id AND l1._locale = $2::"_locales"
     LEFT JOIN gift_products_locales l2
       ON l2._parent_id = gp.id AND l2._locale <> $2::"_locales"`

async function findByToken(token: string, locale: 'ar' | 'en'): Promise<LandingRow | null> {
  if (!isWellFormedGiftPageToken(token)) return null
  const res = await getPgPool().query<LandingRow>(
    `${LANDING_SELECT}
     WHERE gv.gift_token_hash = $1
     LIMIT 1`,
    [hashGiftPageToken(token), locale],
  )
  return res.rows[0] ?? null
}

export function resolveLandingState(row: LandingRow, now = new Date()): GiftLandingState {
  switch (row.status) {
    case 'pending_payment':
      return 'unpaid'
    case 'issued':
      return row.expires_at && row.expires_at.getTime() < now.getTime() ? 'expired' : 'ready'
    case 'expired':
      return 'expired'
    case 'revoked':
    case 'cancelled':
      return 'revoked'
    case 'redeemed':
    case 'awaiting_scheduling':
    case 'fulfilled':
      return 'already_redeemed'
    default:
      // pending_payment etc. must never be viewable.
      return 'invalid'
  }
}

function toDto(row: LandingRow, state: GiftLandingState): GiftLandingDto {
  if (state === 'invalid') return { state }
  if (state !== 'ready') return { state, giftReference: row.gift_reference }
  return {
    state,
    giftReference: row.gift_reference,
    giftTitle: row.title,
    giftType: row.gift_type,
    fulfillmentMode: row.fulfillment_mode,
    recipientName: row.recipient_name,
    senderName: row.sender_name,
    giftMessage: row.gift_message,
    expiresAt: row.expires_at ? row.expires_at.toISOString() : null,
    opened: row.gift_opened_at != null,
    revealed: row.coupon_revealed_at != null,
  }
}

/** Stable, non-secret bucket id for rate limiting a specific link (never the plaintext token). */
export function giftTokenRateLimitId(token: string): string {
  return isWellFormedGiftPageToken(token) ? hashGiftPageToken(token).slice(0, 24) : 'malformed'
}

/** Public preview. Records the first page view. Never includes the coupon. */
export async function loadGiftByPageToken(
  token: string,
  locale: 'ar' | 'en' = 'ar',
  now = new Date(),
): Promise<GiftLandingDto> {
  const row = await findByToken(token, locale)
  if (!row) return { state: 'invalid' }
  const state = resolveLandingState(row, now)
  if (state === 'ready') await markGiftPageOpened(row.id)
  return toDto(row, state)
}

export async function markGiftPageOpened(voucherId: number): Promise<void> {
  await getPgPool().query(
    `UPDATE gift_vouchers
     SET gift_page_opened_at = now(), updated_at = now()
     WHERE id = $1 AND gift_page_opened_at IS NULL`,
    [voucherId],
  )
}

async function requireReady(token: string, locale: 'ar' | 'en', now: Date): Promise<LandingRow> {
  const row = await findByToken(token, locale)
  if (!row) throw new GiftLandingError('This gift link is not valid.', 'invalid', 404)
  const state = resolveLandingState(row, now)
  if (state === 'invalid') throw new GiftLandingError('This gift link is not valid.', 'invalid', 404)
  if (state === 'unpaid') throw new GiftLandingError('This gift is not available until payment is confirmed.', 'unpaid', 403)
  if (state === 'expired') throw new GiftLandingError('This gift has expired.', 'expired', 410)
  if (state === 'revoked') throw new GiftLandingError('This gift is no longer available.', 'revoked', 410)
  if (state === 'already_redeemed') {
    throw new GiftLandingError('This gift has already been used.', 'already_redeemed', 409)
  }
  return row
}

/** Recipient unwrapped the gift. Idempotent. */
export async function markGiftOpened(
  token: string,
  locale: 'ar' | 'en' = 'ar',
  now = new Date(),
): Promise<{ opened: true }> {
  const row = await requireReady(token, locale, now)
  await getPgPool().query(
    `UPDATE gift_vouchers
     SET gift_opened_at = COALESCE(gift_opened_at, now()),
         gift_page_opened_at = COALESCE(gift_page_opened_at, now()),
         updated_at = now()
     WHERE id = $1 AND status = 'issued'::enum_gift_vouchers_status`,
    [row.id],
  )
  return { opened: true }
}

/**
 * Decrypts and returns the redemption code. Requires the gift to have been opened first
 * (so the code can't be scraped from a bare link without the unwrapping step).
 * The plaintext is returned to the caller only; it is never logged or stored.
 */
export async function revealGiftCoupon(
  token: string,
  locale: 'ar' | 'en' = 'ar',
  now = new Date(),
): Promise<{ code: string; expiresAt: string | null }> {
  const row = await requireReady(token, locale, now)
  if (!row.gift_opened_at) {
    throw new GiftLandingError('Open your gift first.', 'not_opened', 409)
  }
  const code = decryptGiftCode(row.code_cipher)
  if (!code) {
    throw new GiftLandingError('The gift code is temporarily unavailable.', 'code_unavailable', 503)
  }
  await getPgPool().query(
    `UPDATE gift_vouchers
     SET coupon_revealed_at = COALESCE(coupon_revealed_at, now()), updated_at = now()
     WHERE id = $1 AND status = 'issued'::enum_gift_vouchers_status`,
    [row.id],
  )
  return { code, expiresAt: row.expires_at ? row.expires_at.toISOString() : null }
}

/** Validates the link for the "continue to redeem" step and returns what the session cookie binds to. */
export async function resolveGiftForRedeemSession(
  token: string,
  now = new Date(),
): Promise<{ voucherId: number; tokenHash: string }> {
  const row = await requireReady(token, 'ar', now)
  if (!row.gift_opened_at) {
    throw new GiftLandingError('Open your gift first.', 'not_opened', 409)
  }
  return { voucherId: row.id, tokenHash: row.gift_token_hash }
}

export type RedeemSessionPrice = {
  amountMinor: number
  currency: string
  displayPrice: string
}

export type RedeemSessionVoucher = {
  id: number
  code: string
  title: string
  recipientName: string | null
  senderName: string | null
  fulfillmentMode: string
  /** What the buyer paid (or, if unknown, the current list price). Display-only; null when unavailable. */
  price: RedeemSessionPrice | null
}

function toPrice(amount: unknown, currency: unknown): RedeemSessionPrice | null {
  const amountMinor = typeof amount === 'string' ? Number(amount) : amount
  if (
    typeof amountMinor !== 'number' ||
    !Number.isInteger(amountMinor) ||
    amountMinor < 0 ||
    typeof currency !== 'string' ||
    currency.length === 0
  ) {
    return null
  }
  return { amountMinor, currency, displayPrice: formatMinorDisplay(amountMinor, currency) }
}

/** Paid price from the voucher's `commercialSnapshot`, else the gift product's list price (ILS first). */
async function resolveRedeemSessionPrice(
  snapshot: unknown,
  giftProductId: number | null,
): Promise<RedeemSessionPrice | null> {
  if (snapshot && typeof snapshot === 'object') {
    const s = snapshot as Record<string, unknown>
    const fromSnapshot = toPrice(s.amountMinor, s.currency)
    if (fromSnapshot) return fromSnapshot
  }
  if (giftProductId == null) return null
  const res = await getPgPool().query<{ currency: string; amount_minor: string }>(
    `SELECT currency::text AS currency, amount_minor::text AS amount_minor
     FROM gift_products_pricing
     WHERE _parent_id = $1
     ORDER BY (currency::text = 'ILS') DESC, purchasable DESC NULLS LAST, _order
     LIMIT 1`,
    [giftProductId],
  )
  const row = res.rows[0]
  return row ? toPrice(row.amount_minor, row.currency) : null
}

/**
 * Server-side lookup for `POST /me/gifts/redeem-session`: re-validates the cookie binding against the
 * current voucher row and decrypts the code. Returns null when the binding is stale or unredeemable.
 */
export async function loadVoucherForRedeemSession(
  session: { vid: number; th: string },
  locale: 'ar' | 'en' = 'ar',
  now = new Date(),
): Promise<RedeemSessionVoucher | null> {
  const res = await getPgPool().query<LandingRow>(
    `${LANDING_SELECT}
     WHERE gv.id = $1
     LIMIT 1`,
    [session.vid, locale],
  )
  const row = res.rows[0]
  if (!row || row.gift_token_hash !== session.th) return null
  if (resolveLandingState(row, now) !== 'ready') return null
  const code = decryptGiftCode(row.code_cipher)
  if (!code) return null
  return {
    id: row.id,
    code,
    title: row.title,
    recipientName: row.recipient_name,
    senderName: row.sender_name,
    fulfillmentMode: row.fulfillment_mode,
    price: await resolveRedeemSessionPrice(row.commercial_snapshot, row.gift_product_id),
  }
}
