import { getEnv } from '@/lib/env'
import { isDeployedEnvironment } from '@/lib/app-env'

export const OAUTH_PKCE_COOKIE = 'seham-oauth-pkce'
export const OAUTH_STATE_COOKIE = 'seham-oauth-state'

/** Build Set-Cookie attributes for short-lived OAuth PKCE/state cookies. */
export function buildOAuthCookie(name: string, value: string, maxAgeSec: number): string {
  const env = getEnv()
  const secure = isDeployedEnvironment(env.APP_ENV) || env.SERVER_URL.startsWith('https://')
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'HttpOnly',
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'SameSite=Lax',
  ]
  if (secure) parts.push('Secure')
  if (env.COOKIE_DOMAIN) parts.push(`Domain=${env.COOKIE_DOMAIN}`)
  return parts.join('; ')
}

export function clearOAuthCookie(name: string): string {
  return buildOAuthCookie(name, '', 0)
}
