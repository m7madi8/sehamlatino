import { isDeployedEnvironment } from '@/lib/app-env'
import { isLocalDatabaseUrl, remoteSslModeAllowed } from '@/lib/database-connection'
import type { AcademyEnv } from '@/lib/env'
import { SEHAM_EMAIL } from '@/lib/email-identity'
import { isObjectStorageConfigured } from '@/lib/media-storage'

const DEV_DB_MARKERS = ['seham_dev_change_me', '@127.0.0.1:55432/', 'localhost:55432']

const PLACEHOLDER_MARKERS = ['REPLACE_WITH', 'change_me', 'CHANGEME']

function containsPlaceholder(value: string): boolean {
  const upper = value.toUpperCase()
  return PLACEHOLDER_MARKERS.some((m) => upper.includes(m.toUpperCase()))
}

/** Fail closed when mandatory production infrastructure is missing or unsafe. */
export function assertProductionSafeEnv(env: AcademyEnv): void {
  if (!isDeployedEnvironment(env.APP_ENV)) {
    return
  }

  if (!env.GIFT_CODE_PEPPER || env.GIFT_CODE_PEPPER.length < 16) {
    throw new Error(
      '[Seham Academy OS] GIFT_CODE_PEPPER is required in staging/production (min 16 characters).',
    )
  }

  if (containsPlaceholder(env.PAYLOAD_SECRET)) {
    throw new Error('[Seham Academy OS] PAYLOAD_SECRET must not use template placeholders in staging/production.')
  }

  for (const marker of DEV_DB_MARKERS) {
    if (env.DATABASE_URL.includes(marker)) {
      throw new Error(
        '[Seham Academy OS] DATABASE_URL appears to be a development database — not allowed in staging/production.',
      )
    }
  }

  if (!isLocalDatabaseUrl(env.DATABASE_URL) && !remoteSslModeAllowed(env.DATABASE_URL)) {
    throw new Error(
      '[Seham Academy OS] Remote databases in staging/production must use sslmode=require or sslmode=verify-full.',
    )
  }

  if (env.MEDIA_STORAGE_MODE === 'local') {
    throw new Error(
      '[Seham Academy OS] MEDIA_STORAGE_MODE=local is not permitted in staging/production. Configure S3-compatible object storage.',
    )
  }

  if (env.MEDIA_STORAGE_MODE === 's3' && !isObjectStorageConfigured(env)) {
    throw new Error(
      '[Seham Academy OS] MEDIA_STORAGE_MODE=s3 requires S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY.',
    )
  }

  if (env.EMAIL_PROVIDER === 'resend' && !env.EMAIL_API_KEY) {
    throw new Error(
      '[Seham Academy OS] EMAIL_PROVIDER=resend requires RESEND_API_KEY (or EMAIL_API_KEY) in staging/production.',
    )
  }

  if (env.EMAIL_PROVIDER === 'console') {
    throw new Error(
      '[Seham Academy OS] EMAIL_PROVIDER=console is not permitted in staging/production.',
    )
  }

  if (env.EMAIL_PROVIDER === 'resend') {
    const from = env.EMAIL_FROM ?? ''
    if (!from.includes(SEHAM_EMAIL)) {
      throw new Error(
        `[Seham Academy OS] EMAIL_FROM must use ${SEHAM_EMAIL} in staging/production (Reply-To receives customer replies).`,
      )
    }
    const replyTo = (env.EMAIL_REPLY_TO ?? '').toLowerCase()
    if (replyTo && replyTo !== SEHAM_EMAIL) {
      throw new Error(
        `[Seham Academy OS] EMAIL_REPLY_TO must be ${SEHAM_EMAIL} in staging/production.`,
      )
    }
  }
}