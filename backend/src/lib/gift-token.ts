import { createHash, randomBytes } from 'node:crypto'

import { codePepper } from '@/lib/gift-code'

/** 32 random bytes → 43 base64url characters (no padding). */
const GIFT_PAGE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/

export function isWellFormedGiftPageToken(value: unknown): value is string {
  return typeof value === 'string' && GIFT_PAGE_TOKEN_PATTERN.test(value)
}

/**
 * Hash stored in `gift-vouchers.giftTokenHash`. Domain-separated from redemption-code hashes so a
 * page token can never collide with / substitute for a code hash.
 */
export function hashGiftPageToken(plain: string): string {
  return createHash('sha256').update(`gift-page-token:${plain}:${codePepper()}`).digest('hex')
}

/** Public landing token (link secret). Plaintext is shown once to the notification layer only. */
export function generateGiftPageToken(): { plain: string; hash: string } {
  const plain = randomBytes(32).toString('base64url')
  return { plain, hash: hashGiftPageToken(plain) }
}
