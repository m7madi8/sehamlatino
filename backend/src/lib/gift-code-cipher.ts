import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from 'node:crypto'

import { getEnv } from '@/lib/env'

/**
 * AES-256-GCM envelope for gift secrets that must be recoverable server-side
 * (redemption code reveal, notification retries). Plaintext is never logged.
 *
 * Format: `v1.<iv>.<tag>.<ciphertext>` (base64url segments).
 *
 * Key source:
 *   1. `GIFT_CODE_ENCRYPTION_KEY` (32-byte hex) — required in production practice.
 *   2. Otherwise scrypt-derived from `PAYLOAD_SECRET` + `GIFT_CODE_PEPPER` (dev/test convenience;
 *      rotating either secret makes existing ciphertexts unreadable).
 */

const VERSION = 'v1'
const IV_BYTES = 12

export type GiftCipherPurpose = 'gift-code' | 'gift-page-token'

let derivedKeyCache: { fingerprint: string; key: Buffer } | null = null

function resolveKey(): Buffer {
  const env = getEnv()
  const explicit = env.GIFT_CODE_ENCRYPTION_KEY
  if (explicit) {
    return Buffer.from(explicit, 'hex')
  }

  const material = `${env.PAYLOAD_SECRET}\u0000${env.GIFT_CODE_PEPPER ?? 'seham-dev-only-gift-pepper-not-for-production'}`
  const fingerprint = createHash('sha256').update(material).digest('hex')
  if (derivedKeyCache?.fingerprint === fingerprint) return derivedKeyCache.key
  const key = scryptSync(material, 'seham:gift-code-cipher:v1', 32)
  derivedKeyCache = { fingerprint, key }
  return key
}

function aad(purpose: GiftCipherPurpose): Buffer {
  return Buffer.from(`seham:${purpose}:${VERSION}`, 'utf8')
}

export function encryptGiftSecret(plain: string, purpose: GiftCipherPurpose): string {
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv('aes-256-gcm', resolveKey(), iv)
  cipher.setAAD(aad(purpose))
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return [VERSION, iv.toString('base64url'), tag.toString('base64url'), encrypted.toString('base64url')].join('.')
}

/** Returns null when the envelope is malformed, tampered with, or the key changed. */
export function decryptGiftSecret(envelope: string | null | undefined, purpose: GiftCipherPurpose): string | null {
  if (!envelope) return null
  const parts = envelope.split('.')
  if (parts.length !== 4 || parts[0] !== VERSION) return null
  try {
    const iv = Buffer.from(parts[1]!, 'base64url')
    const tag = Buffer.from(parts[2]!, 'base64url')
    const data = Buffer.from(parts[3]!, 'base64url')
    if (iv.length !== IV_BYTES || tag.length !== 16) return null
    const decipher = createDecipheriv('aes-256-gcm', resolveKey(), iv)
    decipher.setAAD(aad(purpose))
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}

export function encryptGiftCode(plain: string): string {
  return encryptGiftSecret(plain, 'gift-code')
}

export function decryptGiftCode(cipher: string | null | undefined): string | null {
  return decryptGiftSecret(cipher, 'gift-code')
}

export function encryptGiftPageToken(plain: string): string {
  return encryptGiftSecret(plain, 'gift-page-token')
}

export function decryptGiftPageToken(cipher: string | null | undefined): string | null {
  return decryptGiftSecret(cipher, 'gift-page-token')
}
