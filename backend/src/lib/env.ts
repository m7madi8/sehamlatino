import 'dotenv/config'

export type AppEnv = 'development' | 'test' | 'production'

export type AcademyEnv = {
  APP_ENV: AppEnv
  DATABASE_URL: string
  PAYLOAD_SECRET: string
  SERVER_URL: string
  FRONTEND_URL: string
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  BUNNY_LIBRARY_ID?: string
  BUNNY_API_KEY?: string
  BUNNY_TOKEN_AUTH_KEY?: string
  PAYMENT_PROVIDER?: string
  PAYMENT_API_KEY?: string
  PAYMENT_WEBHOOK_SECRET?: string
  EMAIL_PROVIDER?: string
  EMAIL_API_KEY?: string
  EMAIL_FROM?: string
  GIFT_CODE_PEPPER?: string
}

const MIN_PAYLOAD_SECRET_LENGTH = 32

function requireString(name: string, value: string | undefined): string {
  const trimmed = value?.trim()
  if (!trimmed) {
    throw new Error(
      `[Seham Academy OS] Missing required environment variable: ${name}. Copy backend/.env.example to backend/.env and configure it.`,
    )
  }
  return trimmed
}

function parseAppEnv(raw: string): AppEnv {
  if (raw === 'development' || raw === 'test' || raw === 'production') {
    return raw
  }
  throw new Error(
    `[Seham Academy OS] APP_ENV must be development, test, or production (received: ${raw})`,
  )
}

let cached: AcademyEnv | null = null

/** Test-only: reload env after `process.env` mutation (integration tests). */
export function resetEnvCacheForTests(): void {
  if (process.env.APP_ENV === 'test') {
    cached = null
  }
}

/** Validated server environment (never expose to client bundles). */
export function getEnv(): AcademyEnv {
  if (cached) {
    return cached
  }

  const APP_ENV = parseAppEnv(requireString('APP_ENV', process.env.APP_ENV))
  const DATABASE_URL = requireString('DATABASE_URL', process.env.DATABASE_URL)

  if (!DATABASE_URL.startsWith('postgresql://') && !DATABASE_URL.startsWith('postgres://')) {
    throw new Error(
      '[Seham Academy OS] DATABASE_URL must be a PostgreSQL connection string (postgresql://...).',
    )
  }

  const PAYLOAD_SECRET = requireString('PAYLOAD_SECRET', process.env.PAYLOAD_SECRET)
  if (PAYLOAD_SECRET.length < MIN_PAYLOAD_SECRET_LENGTH) {
    throw new Error(
      `[Seham Academy OS] PAYLOAD_SECRET must be at least ${MIN_PAYLOAD_SECRET_LENGTH} characters. Generate one with: openssl rand -base64 48`,
    )
  }

  const SERVER_URL = requireString('SERVER_URL', process.env.SERVER_URL).replace(/\/$/, '')
  const FRONTEND_URL = requireString('FRONTEND_URL', process.env.FRONTEND_URL).replace(/\/$/, '')

  try {
    new URL(SERVER_URL)
    new URL(FRONTEND_URL)
  } catch {
    throw new Error('[Seham Academy OS] SERVER_URL and FRONTEND_URL must be valid absolute URLs.')
  }

  cached = {
    APP_ENV,
    DATABASE_URL,
    PAYLOAD_SECRET,
    SERVER_URL,
    FRONTEND_URL,
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID?.trim() || undefined,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET?.trim() || undefined,
    BUNNY_LIBRARY_ID: process.env.BUNNY_LIBRARY_ID?.trim() || undefined,
    BUNNY_API_KEY: process.env.BUNNY_API_KEY?.trim() || undefined,
    BUNNY_TOKEN_AUTH_KEY: process.env.BUNNY_TOKEN_AUTH_KEY?.trim() || undefined,
    PAYMENT_PROVIDER: process.env.PAYMENT_PROVIDER?.trim() || undefined,
    PAYMENT_API_KEY: process.env.PAYMENT_API_KEY?.trim() || undefined,
    PAYMENT_WEBHOOK_SECRET: process.env.PAYMENT_WEBHOOK_SECRET?.trim() || undefined,
    EMAIL_PROVIDER: process.env.EMAIL_PROVIDER?.trim() || undefined,
    EMAIL_API_KEY: process.env.EMAIL_API_KEY?.trim() || undefined,
    EMAIL_FROM: process.env.EMAIL_FROM?.trim() || undefined,
    GIFT_CODE_PEPPER: process.env.GIFT_CODE_PEPPER?.trim() || undefined,
  }

  return cached
}

export function getAllowedOrigins(): string[] {
  const { SERVER_URL, FRONTEND_URL } = getEnv()
  return Array.from(new Set([SERVER_URL, FRONTEND_URL]))
}