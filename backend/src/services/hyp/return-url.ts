import { ACADEMY_API_BASE } from '@/lib/constants'
import { getEnv } from '@/lib/env'

/**
 * Hyp success redirect must hit the backend (APISign VERIFY runs server-side).
 * Configure HYP_RETURN_URL in Hyp Portal to match this URL.
 */
export function resolveHypReturnUrl(): string | null {
  const explicit = String(process.env.HYP_RETURN_URL || '').trim().replace(/\/+$/, '')
  if (explicit) return explicit

  try {
    const serverUrl = getEnv().SERVER_URL.replace(/\/+$/, '')
    return `${serverUrl}${ACADEMY_API_BASE}/payment/hyp/return`
  } catch {
    return null
  }
}