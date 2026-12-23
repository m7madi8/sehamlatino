import { getEnv } from '@/lib/env'

/** Official lockup for light backgrounds (site static asset). */
const EMAIL_LOGO_PATH = '/img/brand/seham-logo-ink.png'

export function resolveEmailLogoUrl(): string | null {
  try {
    const base = getEnv().FRONTEND_URL?.replace(/\/$/, '')
    if (!base) return null
    return `${base}${EMAIL_LOGO_PATH}`
  } catch {
    return null
  }
}