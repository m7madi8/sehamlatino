import { createHash } from 'node:crypto'

import { getEnv } from '@/lib/env'

/**
 * Bunny Stream **Embed View Token Authentication** (official).
 * @see https://docs.bunny.net/docs/stream-token-authentication
 * @see https://docs.bunny.net/docs/stream/player/signed-embeds
 *
 * token = SHA256_HEX(token_security_key + video_id + expires_seconds)
 * embed: https://player.mediadelivery.net/embed/{libraryId}/{videoId}?token=...&expires=...
 *
 * Distinct from CDN / path-style token auth used for raw HLS delivery.
 */
export type BunnyPlaybackConfig = {
  libraryId: string
  tokenAuthKey: string
  defaultTtlSeconds: number
  apiKey?: string
}

const DEFAULT_TTL = 60 * 60
const MIN_TTL = 60
const MAX_TTL = 4 * 60 * 60

export function getBunnyPlaybackConfig(): BunnyPlaybackConfig | null {
  const env = getEnv()
  const libraryId = env.BUNNY_LIBRARY_ID
  const tokenAuthKey = env.BUNNY_TOKEN_AUTH_KEY
  if (!libraryId || !tokenAuthKey) return null

  const rawTtl = Number(process.env.BUNNY_PLAYBACK_TOKEN_TTL ?? DEFAULT_TTL)
  const defaultTtlSeconds = Number.isFinite(rawTtl)
    ? Math.min(MAX_TTL, Math.max(MIN_TTL, Math.floor(rawTtl)))
    : DEFAULT_TTL

  return {
    libraryId,
    tokenAuthKey,
    defaultTtlSeconds,
    apiKey: env.BUNNY_API_KEY,
  }
}

export function signBunnyEmbedUrl(args: {
  libraryId: string
  videoId: string
  tokenAuthKey: string
  expiresUnixSeconds: number
}): string {
  const { libraryId, videoId, tokenAuthKey, expiresUnixSeconds } = args
  const token = createHash('sha256')
    .update(`${tokenAuthKey}${videoId}${expiresUnixSeconds}`)
    .digest('hex')
  const query = new URLSearchParams({
    token,
    expires: String(expiresUnixSeconds),
  })
  return `https://player.mediadelivery.net/embed/${libraryId}/${videoId}?${query.toString()}`
}

export function computePlaybackExpiryUnix(args: {
  nowMs?: number
  ttlSeconds: number
  enrollmentExpiresAt?: string | null
}): number {
  const nowMs = args.nowMs ?? Date.now()
  const capAt = nowMs + args.ttlSeconds * 1000
  let effectiveMs = capAt
  if (args.enrollmentExpiresAt) {
    const enrollEnd = new Date(args.enrollmentExpiresAt).getTime()
    if (Number.isFinite(enrollEnd)) {
      effectiveMs = Math.min(capAt, enrollEnd)
    }
  }
  return Math.floor(effectiveMs / 1000)
}