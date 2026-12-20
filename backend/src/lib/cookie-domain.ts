import type { AcademyEnv } from '@/lib/env'
import { getEnv } from '@/lib/env'

function hostnameFromUrl(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase()
  } catch {
    return null
  }
}

/** Hostnames that may receive academy student session cookies. */
export function collectAuthCookieHosts(env: AcademyEnv): string[] {
  const hosts = new Set<string>()
  for (const url of [env.SERVER_URL, env.FRONTEND_URL, ...env.TRUSTED_ORIGINS]) {
    const host = hostnameFromUrl(url)
    if (host) hosts.add(host)
  }
  return [...hosts]
}

/**
 * When both apex and `www` appear in auth URLs, share cookies on the registrable apex
 * (e.g. `sehamlatino.co`) so redirects between hosts do not drop login.
 * Does not generalize to arbitrary sibling subdomains.
 */
export function inferWwwApexCookieDomain(hosts: string[]): string | undefined {
  const set = new Set(hosts.map((h) => h.toLowerCase()))
  for (const host of set) {
    if (!host.startsWith('www.')) continue
    const apex = host.slice(4)
    if (!apex || apex.includes('/') || !apex.includes('.')) continue
    if (set.has(apex)) return apex
  }
  return undefined
}

function normalizeExplicitCookieDomain(domain: string): string {
  const trimmed = domain.trim()
  if (!trimmed) return trimmed
  return trimmed.startsWith('.') ? trimmed.slice(1) : trimmed
}

/**
 * Domain attribute for academy session cookies (student JWT, OAuth PKCE).
 * Explicit `COOKIE_DOMAIN` wins; otherwise infer www/apex pairs from env URLs.
 */
export function resolveStudentCookieDomain(env?: AcademyEnv): string | undefined {
  const e = env ?? getEnv()
  if (e.COOKIE_DOMAIN) {
    return normalizeExplicitCookieDomain(e.COOKIE_DOMAIN)
  }
  return inferWwwApexCookieDomain(collectAuthCookieHosts(e))
}