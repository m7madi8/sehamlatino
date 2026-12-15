import { describe, expect, it } from 'vitest'

import { assertProductionSafeEnv } from '@/lib/production-validation'
import type { AcademyEnv } from '@/lib/env'

function baseEnv(overrides: Partial<AcademyEnv> = {}): AcademyEnv {
  return {
    APP_ENV: 'production',
    DATABASE_URL: 'postgresql://user:pass@db.example.com:5432/seham_prod?sslmode=require',
    DATABASE_DIRECT_URL: 'postgresql://user:pass@db.example.com:5432/seham_prod?sslmode=require',
    DATABASE_SCHEMA_PUSH: false,
    PAYLOAD_SECRET: 'x'.repeat(48),
    SERVER_URL: 'https://admin.sehamlatino.com',
    FRONTEND_URL: 'https://sehamlatino.com',
    TRUSTED_ORIGINS: ['https://admin.sehamlatino.com', 'https://sehamlatino.com'],
    DATABASE_POOL_MAX: 12,
    MEDIA_STORAGE_MODE: 's3',
    S3_BUCKET: 'bucket',
    S3_ACCESS_KEY_ID: 'key',
    S3_SECRET_ACCESS_KEY: 'secret',
    GIFT_CODE_PEPPER: 'pepper-with-enough-length',
    EMAIL_PROVIDER: 'resend',
    EMAIL_API_KEY: 're_test',
    EMAIL_FROM: 'Seham Latino <seham@sehamlatino.co>',
    EMAIL_REPLY_TO: 'seham@sehamlatino.co',
    NOTIFICATION_WORKER_BATCH_SIZE: 10,
    NOTIFICATION_MAX_ATTEMPTS: 8,
    ...overrides,
  }
}

describe('production environment validation', () => {
  it('accepts a complete production configuration', () => {
    expect(() => assertProductionSafeEnv(baseEnv())).not.toThrow()
  })

  it('rejects development database markers in production', () => {
    expect(() =>
      assertProductionSafeEnv(baseEnv({ DATABASE_URL: 'postgresql://seham:seham_dev_change_me@127.0.0.1:55432/x' })),
    ).toThrow(/development database/)
  })

  it('rejects a remote production database without TLS', () => {
    expect(() =>
      assertProductionSafeEnv(
        baseEnv({ DATABASE_URL: 'postgresql://user:pass@db.example.com:5432/seham_prod' }),
      ),
    ).toThrow(/sslmode=require/)
  })

  it('rejects local media mode in production', () => {
    expect(() => assertProductionSafeEnv(baseEnv({ MEDIA_STORAGE_MODE: 'local' }))).toThrow(/MEDIA_STORAGE_MODE=local/)
  })

  it('rejects console email provider in production', () => {
    expect(() =>
      assertProductionSafeEnv(baseEnv({ EMAIL_PROVIDER: 'console', EMAIL_API_KEY: undefined })),
    ).toThrow(/console/)
  })

  it('rejects non-Seham EMAIL_FROM in production', () => {
    expect(() =>
      assertProductionSafeEnv(baseEnv({ EMAIL_FROM: 'Academy <notify@example.com>' })),
    ).toThrow(/EMAIL_FROM/)
  })
})