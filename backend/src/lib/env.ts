import { config as loadDotenv } from 'dotenv'

// On Vercel, only platform env applies — never merge a shipped or cached `.env` DATABASE_URL with DATABASE_URI.
if (!process.env.VERCEL) {
  loadDotenv()
}

import { isDeployedEnvironment } from '@/lib/app-env'
import {
  assertVercelDatabaseIsolation,
  isLocalDatabaseUrl,
  isPayloadMigrationProcess,
  resolveDatabaseTargets,
  resolvePoolMax,
  selectActiveDatabaseUrl,
  shouldPushDatabaseSchema,
} from '@/lib/database-connection'
import { resolveResendApiKey } from '@/lib/email-credentials'
import { normalizeLoopbackDevUrl } from '@/lib/loopback-origin'
import { assertProductionSafeEnv } from '@/lib/production-validation'

export type AppEnv = 'development' | 'test' | 'staging' | 'production'

export type EmailProviderName = 'resend' | 'console' | 'stub'

export type AcademyEnv = {
  APP_ENV: AppEnv
  /** Connection string for this process: pooled at runtime, direct while migrating. */
  DATABASE_URL: string
  /** Direct connection used for migrations and backup tools. */
  DATABASE_DIRECT_URL: string
  /** False on staging, production, and any non-local database. */
  DATABASE_SCHEMA_PUSH: boolean
  PAYLOAD_SECRET: string
  SERVER_URL: string
  FRONTEND_URL: string
  TRUSTED_ORIGINS: string[]
  COOKIE_DOMAIN?: string
  DATABASE_POOL_MAX: number
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  BUNNY_LIBRARY_ID?: string
  BUNNY_API_KEY?: string
  BUNNY_TOKEN_AUTH_KEY?: string
  PAYMENT_PROVIDER?: string
  PAYMENT_API_KEY?: string
  PAYMENT_WEBHOOK_SECRET?: string
  EMAIL_PROVIDER?: EmailProviderName
  /** Resolved from RESEND_API_KEY or legacy EMAIL_API_KEY. */
  EMAIL_API_KEY?: string
  EMAIL_FROM?: string
  EMAIL_REPLY_TO?: string
  GIFT_CODE_PEPPER?: string
  /** 32-byte hex (64 chars). AES-256-GCM key for recoverable gift secrets. Falls back to a derived key when unset. */
  GIFT_CODE_ENCRYPTION_KEY?: string
  /** Meta WhatsApp Cloud API — all three of token/phone-id/template are required to send gift links. */
  WHATSAPP_ACCESS_TOKEN?: string
  WHATSAPP_PHONE_NUMBER_ID?: string
  WHATSAPP_GIFT_TEMPLATE_NAME?: string
  /** Template language code (e.g. `ar`, `en_US`). Defaults to `ar`. */
  WHATSAPP_GIFT_TEMPLATE_LANGUAGE?: string
  /**
   * True only after Meta approves a 4th body variable for the personal message.
   * The live template is three variables; do not send a fourth until this is true.
   */
  WHATSAPP_GIFT_TEMPLATE_INCLUDES_MESSAGE: boolean
  /** Graph API version, e.g. `v21.0`. */
  WHATSAPP_GRAPH_API_VERSION?: string
  WHATSAPP_PAYMENT_TEMPLATE_NAME?: string
  WHATSAPP_PAYMENT_TEMPLATE_LANGUAGE?: string
  WHATSAPP_PAYMENT_CONFIRMED_TEMPLATE_NAME?: string
  WHATSAPP_PAYMENT_CONFIRMED_TEMPLATE_LANGUAGE?: string
  NOTIFICATION_WORKER_SECRET?: string
  NOTIFICATION_WORKER_BATCH_SIZE: number
  NOTIFICATION_MAX_ATTEMPTS: number
  NOTIFICATION_PROCESSING_STALE_MS?: number
  NOTIFICATION_LEASE_RENEWAL_MS?: number
  RESEND_REQUEST_TIMEOUT_MS?: number
  ACADEMY_API_UPSTREAM?: string
}

const MIN_PAYLOAD_SECRET_LENGTH = 32

/** Non-secret stub used only when `next build` evaluates server modules locally without PAYLOAD_SECRET. */
const LOCAL_NEXT_BUILD_PAYLOAD_SECRET_STUB =
  'local-next-build-stub-secret-min-32-chars!!'

function isNextProductionBuildPhase(): boolean {
  if (process.env.NODE_ENV !== 'production') return false
  const phase = process.env.NEXT_PHASE
  if (phase === 'phase-production-build' || phase === 'phase-export') return true
  return process.env.npm_lifecycle_event === 'build'
}

function resolvePayloadSecret(): string {
  const trimmed = process.env.PAYLOAD_SECRET?.trim()
  if (trimmed) return trimmed
  if (process.env.VERCEL) {
    return requireString('PAYLOAD_SECRET', trimmed)
  }
  if (isNextProductionBuildPhase()) {
    return LOCAL_NEXT_BUILD_PAYLOAD_SECRET_STUB
  }
  return requireString('PAYLOAD_SECRET', trimmed)
}

function requireString(name: string, value: string | undefined): string {
  const trimmed = value?.trim()
  if (!trimmed) {
    throw new Error(
      `[Seham Academy OS] Missing required environment variable: ${name}. Copy backend/.env.example to backend/.env and configure it.`,
    )
  }
  return trimmed
}

function optionalString(value: string | undefined): string | undefined {
  const trimmed = value?.trim()
  return trimmed || undefined
}

function parsePositiveInt(name: string, raw: string | undefined, fallback: number): number {
  if (!raw?.trim()) return fallback
  const n = Number.parseInt(raw, 10)
  if (!Number.isFinite(n) || n < 1) {
    throw new Error(`[Seham Academy OS] ${name} must be a positive integer.`)
  }
  return n
}

function parseAppEnv(raw: string): AppEnv {
  if (raw === 'development' || raw === 'test' || raw === 'staging' || raw === 'production') {
    return raw
  }
  throw new Error(
    `[Seham Academy OS] APP_ENV must be development, test, staging, or production (received: ${raw})`,
  )
}

/** When APP_ENV is unset on Vercel, infer it from VERCEL_ENV so Preview builds can compile. */
export function resolveAppEnvFromProcess(
  env: Record<string, string | undefined> = process.env,
): string {
  const explicit = env.APP_ENV?.trim()
  if (explicit) return explicit
  if (env.VERCEL === '1' || env.VERCEL) {
    const vercelEnv = env.VERCEL_ENV?.trim().toLowerCase()
    if (vercelEnv === 'production') return 'production'
    if (vercelEnv === 'preview') return 'staging'
    if (vercelEnv === 'development') return 'development'
    return 'staging'
  }
  return requireString('APP_ENV', env.APP_ENV)
}

function parseTrustedOrigins(raw: string | undefined, serverUrl: string, frontendUrl: string): string[] {
  const origins = new Set<string>([serverUrl, frontendUrl])
  if (raw?.trim()) {
    for (const part of raw.split(',')) {
      const o = part.trim().replace(/\/$/, '')
      if (!o || o === 'undefined') continue
      try {
        new URL(o)
        origins.add(o)
      } catch {
        throw new Error(`[Seham Academy OS] Invalid origin in TRUSTED_ORIGINS: ${part}`)
      }
    }
  }
  return Array.from(origins)
}

function parseEmailProvider(raw: string | undefined): EmailProviderName | undefined {
  const value = raw?.trim().toLowerCase()
  if (!value) return undefined
  if (value === 'resend' || value === 'console' || value === 'stub') return value
  throw new Error('[Seham Academy OS] EMAIL_PROVIDER must be resend, console, or stub.')
}

function parseGiftEncryptionKey(raw: string | undefined): string | undefined {
  const value = optionalString(raw)
  if (!value) return undefined
  if (!/^[0-9a-fA-F]{64}$/.test(value)) {
    throw new Error(
      '[Seham Academy OS] GIFT_CODE_ENCRYPTION_KEY must be 32 bytes as 64 hex characters. Generate one with: openssl rand -hex 32',
    )
  }
  return value.toLowerCase()
}

let cached: AcademyEnv | null = null

/** Test-only: reload env after `process.env` mutation (integration tests). */
export function resetEnvCacheForTests(): void {
  if (process.env.APP_ENV === 'test' || process.env.SEHAM_OPS_DATABASE_URL) {
    cached = null
  }
}

/** Validated server environment (never expose to client bundles). */
export function getEnv(): AcademyEnv {
  if (cached) {
    return cached
  }

  const APP_ENV = parseAppEnv(resolveAppEnvFromProcess(process.env))
  if (!isNextProductionBuildPhase()) {
    assertVercelDatabaseIsolation(process.env, APP_ENV)
  }

  const databaseTargets = resolveDatabaseTargets(process.env)
  const DATABASE_URL = selectActiveDatabaseUrl(databaseTargets, isPayloadMigrationProcess(process.env))
  const DATABASE_DIRECT_URL = databaseTargets.directUrl
  let DATABASE_SCHEMA_PUSH = shouldPushDatabaseSchema(APP_ENV, DATABASE_URL)
  if (process.env.DATABASE_SCHEMA_PUSH === 'false' && isLocalDatabaseUrl(DATABASE_URL)) {
    DATABASE_SCHEMA_PUSH = false
  }

  const PAYLOAD_SECRET = resolvePayloadSecret()
  if (PAYLOAD_SECRET.length < MIN_PAYLOAD_SECRET_LENGTH) {
    throw new Error(
      `[Seham Academy OS] PAYLOAD_SECRET must be at least ${MIN_PAYLOAD_SECRET_LENGTH} characters. Generate one with: openssl rand -base64 48`,
    )
  }

  const SERVER_URL = normalizeLoopbackDevUrl(
    requireString('SERVER_URL', process.env.SERVER_URL),
    APP_ENV,
  )
  const FRONTEND_URL = normalizeLoopbackDevUrl(
    requireString('FRONTEND_URL', process.env.FRONTEND_URL),
    APP_ENV,
  )

  try {
    new URL(SERVER_URL)
    new URL(FRONTEND_URL)
  } catch {
    throw new Error('[Seham Academy OS] SERVER_URL and FRONTEND_URL must be valid absolute URLs.')
  }

  const TRUSTED_ORIGINS = parseTrustedOrigins(process.env.TRUSTED_ORIGINS, SERVER_URL, FRONTEND_URL)

  const cookieDomain = optionalString(process.env.COOKIE_DOMAIN)
  if (cookieDomain && cookieDomain.includes('/')) {
    throw new Error('[Seham Academy OS] COOKIE_DOMAIN must not include path segments.')
  }

  const env: AcademyEnv = {
    APP_ENV,
    DATABASE_URL,
    DATABASE_DIRECT_URL,
    DATABASE_SCHEMA_PUSH,
    PAYLOAD_SECRET,
    SERVER_URL,
    FRONTEND_URL,
    TRUSTED_ORIGINS,
    COOKIE_DOMAIN: cookieDomain,
    DATABASE_POOL_MAX: resolvePoolMax(process.env),
    GOOGLE_CLIENT_ID: optionalString(process.env.GOOGLE_CLIENT_ID),
    GOOGLE_CLIENT_SECRET: optionalString(process.env.GOOGLE_CLIENT_SECRET),
    BUNNY_LIBRARY_ID: optionalString(process.env.BUNNY_LIBRARY_ID),
    BUNNY_API_KEY: optionalString(process.env.BUNNY_API_KEY),
    BUNNY_TOKEN_AUTH_KEY: optionalString(process.env.BUNNY_TOKEN_AUTH_KEY),
    PAYMENT_PROVIDER: optionalString(process.env.PAYMENT_PROVIDER),
    PAYMENT_API_KEY: optionalString(process.env.PAYMENT_API_KEY),
    PAYMENT_WEBHOOK_SECRET: optionalString(process.env.PAYMENT_WEBHOOK_SECRET),
    EMAIL_PROVIDER: parseEmailProvider(process.env.EMAIL_PROVIDER),
    EMAIL_API_KEY: resolveResendApiKey(process.env),
    EMAIL_FROM: optionalString(process.env.EMAIL_FROM),
    EMAIL_REPLY_TO: optionalString(process.env.EMAIL_REPLY_TO),
    GIFT_CODE_PEPPER: optionalString(process.env.GIFT_CODE_PEPPER),
    GIFT_CODE_ENCRYPTION_KEY: parseGiftEncryptionKey(process.env.GIFT_CODE_ENCRYPTION_KEY),
    WHATSAPP_ACCESS_TOKEN: optionalString(process.env.WHATSAPP_ACCESS_TOKEN),
    WHATSAPP_PHONE_NUMBER_ID: optionalString(process.env.WHATSAPP_PHONE_NUMBER_ID),
    WHATSAPP_GIFT_TEMPLATE_NAME: optionalString(process.env.WHATSAPP_GIFT_TEMPLATE_NAME),
    WHATSAPP_GIFT_TEMPLATE_LANGUAGE: optionalString(process.env.WHATSAPP_GIFT_TEMPLATE_LANGUAGE),
    WHATSAPP_GIFT_TEMPLATE_INCLUDES_MESSAGE: process.env.WHATSAPP_GIFT_TEMPLATE_INCLUDES_MESSAGE === 'true',
    WHATSAPP_GRAPH_API_VERSION: optionalString(process.env.WHATSAPP_GRAPH_API_VERSION),
    WHATSAPP_PAYMENT_TEMPLATE_NAME: optionalString(process.env.WHATSAPP_PAYMENT_TEMPLATE_NAME),
    WHATSAPP_PAYMENT_TEMPLATE_LANGUAGE: optionalString(process.env.WHATSAPP_PAYMENT_TEMPLATE_LANGUAGE),
    WHATSAPP_PAYMENT_CONFIRMED_TEMPLATE_NAME: optionalString(
      process.env.WHATSAPP_PAYMENT_CONFIRMED_TEMPLATE_NAME,
    ),
    WHATSAPP_PAYMENT_CONFIRMED_TEMPLATE_LANGUAGE: optionalString(
      process.env.WHATSAPP_PAYMENT_CONFIRMED_TEMPLATE_LANGUAGE,
    ),
    NOTIFICATION_WORKER_SECRET: optionalString(process.env.NOTIFICATION_WORKER_SECRET),
    NOTIFICATION_WORKER_BATCH_SIZE: parsePositiveInt(
      'NOTIFICATION_WORKER_BATCH_SIZE',
      process.env.NOTIFICATION_WORKER_BATCH_SIZE,
      10,
    ),
    NOTIFICATION_MAX_ATTEMPTS: parsePositiveInt(
      'NOTIFICATION_MAX_ATTEMPTS',
      process.env.NOTIFICATION_MAX_ATTEMPTS,
      8,
    ),
    NOTIFICATION_PROCESSING_STALE_MS: optionalString(process.env.NOTIFICATION_PROCESSING_STALE_MS)
      ? parsePositiveInt(
          'NOTIFICATION_PROCESSING_STALE_MS',
          process.env.NOTIFICATION_PROCESSING_STALE_MS,
          15 * 60 * 1000,
        )
      : undefined,
    NOTIFICATION_LEASE_RENEWAL_MS: optionalString(process.env.NOTIFICATION_LEASE_RENEWAL_MS)
      ? parsePositiveInt(
          'NOTIFICATION_LEASE_RENEWAL_MS',
          process.env.NOTIFICATION_LEASE_RENEWAL_MS,
          5_000,
        )
      : undefined,
    RESEND_REQUEST_TIMEOUT_MS: optionalString(process.env.RESEND_REQUEST_TIMEOUT_MS)
      ? parsePositiveInt('RESEND_REQUEST_TIMEOUT_MS', process.env.RESEND_REQUEST_TIMEOUT_MS, 120_000)
      : undefined,
    ACADEMY_API_UPSTREAM: optionalString(process.env.ACADEMY_API_UPSTREAM)?.replace(/\/$/, ''),
  }

  if (isDeployedEnvironment(APP_ENV) && !isNextProductionBuildPhase()) {
    assertProductionSafeEnv(env)
  }

  cached = env
  return env
}

export function getAllowedOrigins(): string[] {
  return getEnv().TRUSTED_ORIGINS
}