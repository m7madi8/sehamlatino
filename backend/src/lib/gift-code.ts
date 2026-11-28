import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

import { getEnv } from '@/lib/env'

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

/**
 * Pepper is mixed into SHA-256 hashes. Rotating `GIFT_CODE_PEPPER` changes hash outputs —
 * existing vouchers remain valid (stored hash unchanged). New codes issued after rotation
 * use the new pepper; verify both peppers during migration if you re-hash (not automatic).
 */
function codePepper(): string {
  const env = getEnv()
  return env.GIFT_CODE_PEPPER || 'seham-dev-only-gift-pepper-not-for-production'
}

export function normalizeGiftCodeInput(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '')
}

export function hashGiftCode(plain: string): string {
  return createHash('sha256').update(`${plain}:${codePepper()}`).digest('hex')
}

export function giftCodeMatches(plain: string, storedHash: string): boolean {
  const candidate = Buffer.from(hashGiftCode(normalizeGiftCodeInput(plain)), 'utf8')
  const expected = Buffer.from(storedHash, 'utf8')
  if (candidate.length !== expected.length) return false
  return timingSafeEqual(candidate, expected)
}

export function generateGiftRedemptionCode(): { plain: string; hash: string; suffix: string } {
  let body = ''
  const bytes = randomBytes(10)
  for (let i = 0; i < 10; i += 1) {
    body += ALPHABET[bytes[i]! % ALPHABET.length]
  }
  const plain = `SEHAM-${body.slice(0, 5)}-${body.slice(5)}`
  return { plain, hash: hashGiftCode(plain), suffix: body.slice(-4) }
}