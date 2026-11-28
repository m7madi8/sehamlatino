import { requiresStrictOrigin } from '@/lib/app-env'
import { getAllowedOrigins, getEnv } from '@/lib/env'

export function isOriginAllowed(request: Request): boolean {
  const origin = request.headers.get('origin')
  const normalizedOrigin = origin?.replace(/\/$/, '') ?? null

  if (!normalizedOrigin) {
    return !requiresStrictOrigin(getEnv().APP_ENV)
  }

  return getAllowedOrigins().includes(normalizedOrigin)
}