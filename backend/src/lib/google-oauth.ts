import { createHash, randomBytes, timingSafeEqual } from 'crypto'

import { getEnv } from '@/lib/env'
import { pickLatestGooglePhotoUrl } from '@/lib/google-profile'

const GOOGLE_AUTH = 'https://accounts.google.com/o/oauth2/v2/auth'
const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token'
const GOOGLE_JWKS = 'https://www.googleapis.com/oauth2/v3/certs'

export type GoogleOAuthConfig = {
  clientId: string
  clientSecret: string
  redirectUri: string
}

/** Exact Google Authorized Redirect URI for the current SERVER_URL. */
export function getGoogleOAuthRedirectUri(serverUrl = getEnv().SERVER_URL): string {
  return `${serverUrl.replace(/\/$/, '')}/api/academy/v1/auth/google/callback`
}

/** True when env values look like Google Cloud OAuth web client credentials. */
export function isGoogleOAuthCredentialShape(clientId: string, clientSecret: string): boolean {
  const id = clientId.trim()
  const secret = clientSecret.trim()
  return (
    id.length >= 50 &&
    id.endsWith('.apps.googleusercontent.com') &&
    secret.length >= 20 &&
    !/^(changeme|your-|xxx|todo|replace|example|test)/i.test(id) &&
    !/^(changeme|your-|xxx|todo|replace|example|test)/i.test(secret)
  )
}

export function getGoogleOAuthConfig(): GoogleOAuthConfig | null {
  const env = getEnv()
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return null

  if (!isGoogleOAuthCredentialShape(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET)) {
    // Present but not a Google web client ID/secret — treat as unconfigured for local safety.
    return null
  }

  return {
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    redirectUri: getGoogleOAuthRedirectUri(env.SERVER_URL),
  }
}

/** Constant-time compare for OAuth state / verifier tokens. */
export function oauthTokensEqual(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  if (left.length !== right.length) return false
  return timingSafeEqual(left, right)
}

export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  return { verifier, challenge }
}

export function createOAuthState(): string {
  return randomBytes(24).toString('base64url')
}

export function buildGoogleAuthorizeUrl(state: string, challenge: string, config: GoogleOAuthConfig): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    access_type: 'online',
    prompt: 'select_account',
  })
  return `${GOOGLE_AUTH}?${params.toString()}`
}

/** Google may send `aud` as a string or an array of client IDs. */
export function googleIdTokenAudienceMatches(
  aud: string | string[] | undefined,
  clientId: string,
): boolean {
  if (!aud) return false
  if (Array.isArray(aud)) return aud.includes(clientId)
  return aud === clientId
}

export type GoogleIdTokenPayload = {
  iss: string
  aud: string | string[]
  sub: string
  email?: string
  email_verified?: boolean
  exp: number
  nonce?: string
  given_name?: string
  family_name?: string
  name?: string
  picture?: string
}

let jwksCache: { keys: JsonWebKey[]; fetchedAt: number } | null = null

async function getGoogleJwks(): Promise<JsonWebKey[]> {
  const now = Date.now()
  if (jwksCache && now - jwksCache.fetchedAt < 60 * 60 * 1000) {
    return jwksCache.keys
  }
  const res = await fetch(GOOGLE_JWKS, { cache: 'no-store' })
  if (!res.ok) throw new Error('Failed to load Google JWKS')
  const body = (await res.json()) as { keys: JsonWebKey[] }
  jwksCache = { keys: body.keys, fetchedAt: now }
  return body.keys
}

function decodeJwtPart(part: string): Record<string, unknown> {
  const json = Buffer.from(part, 'base64url').toString('utf8')
  return JSON.parse(json) as Record<string, unknown>
}

async function verifyGoogleIdToken(idToken: string, config: GoogleOAuthConfig): Promise<GoogleIdTokenPayload> {
  const [headerB64, payloadB64, signatureB64] = idToken.split('.')
  if (!headerB64 || !payloadB64 || !signatureB64) throw new Error('Invalid ID token format')

  const header = decodeJwtPart(headerB64) as { kid?: string; alg?: string }
  if (header.alg !== 'RS256' || !header.kid) throw new Error('Unsupported JWT header')

  const keys = await getGoogleJwks()
  const jwk = keys.find((k) => (k as { kid?: string }).kid === header.kid)
  if (!jwk) throw new Error('Signing key not found')

  const key = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  )

  const data = new TextEncoder().encode(`${headerB64}.${payloadB64}`)
  const signature = Buffer.from(signatureB64, 'base64url')
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    new Uint8Array(signature),
    data,
  )
  if (!valid) throw new Error('Invalid ID token signature')

  const payload = decodeJwtPart(payloadB64) as GoogleIdTokenPayload
  if (payload.iss !== 'https://accounts.google.com' && payload.iss !== 'accounts.google.com') {
    throw new Error('Invalid token issuer')
  }
  if (!googleIdTokenAudienceMatches(payload.aud, config.clientId)) {
    throw new Error('Invalid token audience')
  }
  if (payload.exp * 1000 < Date.now()) throw new Error('Token expired')
  if (!payload.sub) throw new Error('Missing subject')
  if (payload.email_verified === false) throw new Error('Email not verified by Google')

  return payload
}

export async function exchangeGoogleCode(
  code: string,
  verifier: string,
  config: GoogleOAuthConfig,
): Promise<GoogleIdTokenPayload> {
  const body = new URLSearchParams({
    code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: config.redirectUri,
    grant_type: 'authorization_code',
    code_verifier: verifier,
  })

  const res = await fetch(GOOGLE_TOKEN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    cache: 'no-store',
  })

  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(
      `OAuth token exchange failed (${res.status})${detail ? `: ${detail.slice(0, 280)}` : ''}`,
    )
  }

  const json = (await res.json()) as { id_token?: string; access_token?: string }
  if (!json.id_token) throw new Error('Missing id_token')

  const payload = await verifyGoogleIdToken(json.id_token, config)
  if (!json.access_token) {
    if (!payload.email) throw new Error('Missing email claim and access_token')
    return payload
  }

  const userinfoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${json.access_token}` },
    cache: 'no-store',
  })
  if (!userinfoRes.ok) {
    if (!payload.email) throw new Error('Failed to load Google userinfo')
    return payload
  }

  const userinfo = (await userinfoRes.json()) as {
    sub?: string
    email?: string
    email_verified?: boolean
    given_name?: string
    family_name?: string
    name?: string
    picture?: string
  }
  if (userinfo.sub && userinfo.sub !== payload.sub) throw new Error('Userinfo subject mismatch')
  const email = payload.email || userinfo.email
  if (!email) throw new Error('Google account has no email')
  if (userinfo.email_verified === false && payload.email_verified === false) {
    throw new Error('Email not verified by Google')
  }

  const peoplePhoto = await fetchLatestGooglePeoplePhoto(json.access_token)

  return {
    ...payload,
    email,
    email_verified: userinfo.email_verified ?? payload.email_verified ?? true,
    given_name: userinfo.given_name || payload.given_name,
    family_name: userinfo.family_name || payload.family_name,
    name: userinfo.name || payload.name,
    picture: peoplePhoto || userinfo.picture || payload.picture,
  }
}

async function fetchLatestGooglePeoplePhoto(accessToken: string): Promise<string | undefined> {
  try {
    const res = await fetch('https://people.googleapis.com/v1/people/me?personFields=photos', {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    })
    if (!res.ok) return undefined
    const body = (await res.json()) as { photos?: Array<{ url?: string; default?: boolean; metadata?: { primary?: boolean; source?: { type?: string } } }> }
    return pickLatestGooglePhotoUrl(body.photos) || undefined
  } catch {
    return undefined
  }
}