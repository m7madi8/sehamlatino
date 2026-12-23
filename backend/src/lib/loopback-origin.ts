import type { AppEnv } from '@/lib/env'
import { requiresStrictOrigin } from '@/lib/app-env'

/** In local dev, treat 127.0.0.1 and localhost as one origin for cookies and OAuth. */
export function normalizeLoopbackHostname(hostname: string, appEnv: AppEnv): string {
  if (requiresStrictOrigin(appEnv)) return hostname
  if (hostname === '127.0.0.1') return 'localhost'
  return hostname
}

export function normalizeLoopbackDevUrl(url: string, appEnv: AppEnv): string {
  if (requiresStrictOrigin(appEnv)) return url.replace(/\/$/, '')
  try {
    const parsed = new URL(url)
    const host = normalizeLoopbackHostname(parsed.hostname, appEnv)
    if (host !== parsed.hostname) {
      parsed.hostname = host
      return parsed.toString().replace(/\/$/, '')
    }
  } catch {
    /* keep */
  }
  return url.replace(/\/$/, '')
}

export function isLoopbackOriginAlias(origin: string, allowed: string[]): boolean {
  let parsed: URL
  try {
    parsed = new URL(origin)
  } catch {
    return false
  }
  if (parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost') return false

  for (const entry of allowed) {
    try {
      const allowedUrl = new URL(entry)
      if (allowedUrl.protocol !== parsed.protocol) continue
      if (allowedUrl.port !== parsed.port) continue
      const pair =
        (allowedUrl.hostname === 'localhost' && parsed.hostname === '127.0.0.1') ||
        (allowedUrl.hostname === '127.0.0.1' && parsed.hostname === 'localhost')
      if (pair) return true
    } catch {
      continue
    }
  }
  return false
}