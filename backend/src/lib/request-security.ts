import { requiresStrictOrigin } from '@/lib/app-env'
import { getAllowedOrigins, getEnv } from '@/lib/env'
import { isLoopbackOriginAlias } from '@/lib/loopback-origin'

export function isOriginAllowed(request: Request): boolean {
  const origin = request.headers.get('origin')
  const normalizedOrigin = origin?.replace(/\/$/, '') ?? null

  if (!normalizedOrigin) {
    return !requiresStrictOrigin(getEnv().APP_ENV)
  }

  const allowed = getAllowedOrigins()
  if (allowed.includes(normalizedOrigin)) return true

  if (!requiresStrictOrigin(getEnv().APP_ENV) && isLoopbackOriginAlias(normalizedOrigin, allowed)) {
    return true
  }

  return false
}