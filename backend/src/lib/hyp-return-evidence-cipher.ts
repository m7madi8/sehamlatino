import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from 'node:crypto'

import { getEnv } from '@/lib/env'
import { isDeployedEnvironment } from '@/lib/app-env'

const VERSION = 'v1'
const IV_BYTES = 12
const PURPOSE = 'hyp-return-query'

let derivedKeyCache: { fingerprint: string; key: Buffer } | null = null

function parseExplicitKey(raw: string | undefined): Buffer | null {
  const value = raw?.trim()
  if (!value) return null
  if (!/^[0-9a-fA-F]{64}$/.test(value)) {
    throw new Error(
      '[Seham Academy OS] HYP_RETURN_EVIDENCE_ENCRYPTION_KEY must be 32 bytes as 64 hex characters.',
    )
  }
  return Buffer.from(value, 'hex')
}

export function resolveHypReturnEvidenceKey(): Buffer {
  const env = getEnv()
  const explicit = parseExplicitKey(process.env.HYP_RETURN_EVIDENCE_ENCRYPTION_KEY)
  if (explicit) return explicit

  if (isDeployedEnvironment(env.APP_ENV) && env.APP_ENV === 'production') {
    throw new Error(
      '[Seham Academy OS] HYP_RETURN_EVIDENCE_ENCRYPTION_KEY is required in production for Hyp return evidence.',
    )
  }

  const material = `${env.PAYLOAD_SECRET}\u0000seham:hyp-return-evidence:v1`
  const fingerprint = createHash('sha256').update(material).digest('hex')
  if (derivedKeyCache?.fingerprint === fingerprint) return derivedKeyCache.key
  const key = scryptSync(material, 'seham:hyp-return-evidence-cipher:v1', 32)
  derivedKeyCache = { fingerprint, key }
  return key
}

function aad(): Buffer {
  return Buffer.from(`seham:${PURPOSE}:${VERSION}`, 'utf8')
}

export function encryptHypReturnQuery(plain: string): string {
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv('aes-256-gcm', resolveHypReturnEvidenceKey(), iv)
  cipher.setAAD(aad())
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return [VERSION, iv.toString('base64url'), tag.toString('base64url'), encrypted.toString('base64url')].join('.')
}

export function decryptHypReturnQuery(envelope: string | null | undefined): string | null {
  if (!envelope) return null
  const parts = envelope.split('.')
  if (parts.length !== 4 || parts[0] !== VERSION) return null
  try {
    const iv = Buffer.from(parts[1]!, 'base64url')
    const tag = Buffer.from(parts[2]!, 'base64url')
    const data = Buffer.from(parts[3]!, 'base64url')
    if (iv.length !== IV_BYTES || tag.length !== 16) return null
    const decipher = createDecipheriv('aes-256-gcm', resolveHypReturnEvidenceKey(), iv)
    decipher.setAAD(aad())
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}

export function sha256HypReturnQuery(rawQuery: string): string {
  return createHash('sha256').update(rawQuery, 'utf8').digest('hex')
}