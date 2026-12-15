import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

import { isDeployedEnvironment } from '@/lib/app-env'
import { getEnv } from '@/lib/env'

/**
 * Short-lived, HMAC-signed, HttpOnly cookie that binds a browser to ONE gift voucher after the
 * recipient clicks "continue" on the landing page. It carries no code and no plaintext token —
 * only the voucher id and the (peppered) page-token hash used to detect link rotation/revocation.
 * The redemption code is decrypted server-side in `POST /me/gifts/redeem-session`.
 */

export const GIFT_REDEEM_COOKIE = 'seham-gift-redeem'
export const GIFT_REDEEM_SESSION_TTL_SEC = 30 * 60
/** Scoped so the cookie is only sent to the redeem-session endpoints. */
export const GIFT_REDEEM_COOKIE_PATH = '/api/academy/v1/me/gifts'

export type GiftRedeemSession = {
  v: 1
  /** voucher id */
  vid: number
  /** gift_token_hash at issuance of the session */
  th: string
  /** expiry, unix seconds */
  exp: number
}

function signingKey(): Buffer {
  return createHash('sha256').update(`gift-redeem-session:v1:${getEnv().PAYLOAD_SECRET}`).digest()
}

function mac(body: string): string {
  return createHmac('sha256', signingKey()).update(body).digest('base64url')
}

export function signGiftRedeemSession(
  input: { voucherId: number; tokenHash: string },
  nowMs = Date.now(),
): string {
  const session: GiftRedeemSession = {
    v: 1,
    vid: input.voucherId,
    th: input.tokenHash,
    exp: Math.floor(nowMs / 1000) + GIFT_REDEEM_SESSION_TTL_SEC,
  }
  const body = Buffer.from(JSON.stringify(session), 'utf8').toString('base64url')
  return `${body}.${mac(body)}`
}

export function verifyGiftRedeemSession(
  value: string | null | undefined,
  nowMs = Date.now(),
): GiftRedeemSession | null {
  if (!value) return null
  const parts = value.split('.')
  if (parts.length !== 2) return null
  const [body, signature] = parts as [string, string]

  const expected = Buffer.from(mac(body), 'utf8')
  const actual = Buffer.from(signature, 'utf8')
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Partial<GiftRedeemSession>
    if (parsed.v !== 1) return null
    if (typeof parsed.vid !== 'number' || !Number.isSafeInteger(parsed.vid)) return null
    if (typeof parsed.th !== 'string' || !parsed.th) return null
    if (typeof parsed.exp !== 'number' || parsed.exp * 1000 < nowMs) return null
    return { v: 1, vid: parsed.vid, th: parsed.th, exp: parsed.exp }
  } catch {
    return null
  }
}

function cookieAttributes(maxAgeSec: number): string[] {
  const env = getEnv()
  const attrs = [`Path=${GIFT_REDEEM_COOKIE_PATH}`, `Max-Age=${maxAgeSec}`, 'HttpOnly', 'SameSite=Lax']
  if (isDeployedEnvironment(env.APP_ENV) || process.env.NODE_ENV === 'production') attrs.push('Secure')
  return attrs
}

export function formatGiftRedeemSessionCookie(signedValue: string): string {
  return [`${GIFT_REDEEM_COOKIE}=${signedValue}`, ...cookieAttributes(GIFT_REDEEM_SESSION_TTL_SEC)].join('; ')
}

export function formatClearGiftRedeemSessionCookie(): string {
  return [`${GIFT_REDEEM_COOKIE}=`, ...cookieAttributes(0)].join('; ')
}

export function readGiftRedeemSessionFromHeaders(headers: Headers): GiftRedeemSession | null {
  const header = headers.get('cookie')
  if (!header) return null
  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    if (part.slice(0, idx).trim() === GIFT_REDEEM_COOKIE) {
      return verifyGiftRedeemSession(part.slice(idx + 1).trim())
    }
  }
  return null
}
