import { getBunnyPlaybackConfig, signBunnyEmbedUrl, computePlaybackExpiryUnix } from '@/lib/bunny-playback'

export class BunnyIntegrationError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number = 503,
  ) {
    super(message)
  }
}

export type BunnyVideoMetadata = {
  exists: boolean
  lengthSeconds?: number
  status?: string
  title?: string
}

export function getBunnyIntegrationStatus(): {
  playbackSigning: 'configured' | 'unconfigured'
  managementApi: 'configured' | 'unconfigured'
} {
  const cfg = getBunnyPlaybackConfig()
  return {
    playbackSigning: cfg ? 'configured' : 'unconfigured',
    managementApi: cfg?.apiKey ? 'configured' : 'unconfigured',
  }
}

export function issueEmbedPlayback(args: {
  videoId: string
  libraryIdOverride?: string | null
  enrollmentExpiresAt?: string | null
}): { embedUrl: string; expiresAt: string; expiresUnix: number; provider: 'bunny' } {
  const cfg = getBunnyPlaybackConfig()
  if (!cfg) {
    throw new BunnyIntegrationError(
      'Video playback is not available.',
      'bunny_unavailable',
      503,
    )
  }

  const libraryId = args.libraryIdOverride?.trim() || cfg.libraryId
  const expiresUnix = computePlaybackExpiryUnix({
    ttlSeconds: cfg.defaultTtlSeconds,
    enrollmentExpiresAt: args.enrollmentExpiresAt,
  })

  if (expiresUnix <= Math.floor(Date.now() / 1000)) {
    throw new BunnyIntegrationError('Enrollment access has expired.', 'enrollment_inactive', 403)
  }

  const embedUrl = signBunnyEmbedUrl({
    libraryId,
    videoId: args.videoId,
    tokenAuthKey: cfg.tokenAuthKey,
    expiresUnixSeconds: expiresUnix,
  })

  return {
    provider: 'bunny',
    embedUrl,
    expiresUnix,
    expiresAt: new Date(expiresUnix * 1000).toISOString(),
  }
}

/** Optional: Bunny Stream REST video metadata (requires BUNNY_API_KEY). */
export async function fetchBunnyVideoMetadata(
  videoId: string,
  libraryIdOverride?: string | null,
): Promise<BunnyVideoMetadata> {
  const cfg = getBunnyPlaybackConfig()
  if (!cfg?.apiKey) {
    return { exists: false }
  }
  const libraryId = libraryIdOverride?.trim() || cfg.libraryId
  const url = `https://video.bunnycdn.com/library/${libraryId}/videos/${videoId}`

  const res = await fetch(url, {
    headers: { AccessKey: cfg.apiKey, Accept: 'application/json' },
    cache: 'no-store',
  })

  if (res.status === 404) return { exists: false }
  if (!res.ok) {
    throw new BunnyIntegrationError('Bunny metadata request failed.', 'bunny_metadata_error', 502)
  }

  const body = (await res.json()) as {
    length?: number
    status?: number
    title?: string
  }

  return {
    exists: true,
    lengthSeconds: typeof body.length === 'number' ? Math.round(body.length) : undefined,
    status: body.status != null ? String(body.status) : undefined,
    title: body.title,
  }
}