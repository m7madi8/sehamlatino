import { describe, expect, it } from 'vitest'

import type { AcademyEnv } from '@/lib/env'
import {
  collectAuthCookieHosts,
  inferWwwApexCookieDomain,
  resolveStudentCookieDomain,
} from '@/lib/cookie-domain'

function env(partial: Partial<AcademyEnv>): AcademyEnv {
  return {
    APP_ENV: 'production',
    DATABASE_URL: 'postgresql://x@127.0.0.1:5432/seham_test',
    DATABASE_DIRECT_URL: 'postgresql://x@127.0.0.1:5432/seham_test',
    DATABASE_SCHEMA_PUSH: false,
    PAYLOAD_SECRET: 'x'.repeat(40),
    SERVER_URL: 'https://sehamlatino.co',
    FRONTEND_URL: 'https://sehamlatino.co',
    TRUSTED_ORIGINS: [],
    DATABASE_POOL_MAX: 3,
    NOTIFICATION_WORKER_BATCH_SIZE: 10,
    NOTIFICATION_MAX_ATTEMPTS: 8,
    WHATSAPP_GIFT_TEMPLATE_INCLUDES_MESSAGE: false,
    ...partial,
  }
}

describe('cookie domain resolution', () => {
  it('collects hosts from server, frontend, and trusted origins', () => {
    const hosts = collectAuthCookieHosts(
      env({
        SERVER_URL: 'https://sehamlatino.co',
        FRONTEND_URL: 'https://www.sehamlatino.co',
        TRUSTED_ORIGINS: ['https://admin.sehamlatino.co'],
      }),
    )
    expect(hosts.sort()).toEqual(['admin.sehamlatino.co', 'sehamlatino.co', 'www.sehamlatino.co'])
  })

  it('infers apex domain when both www and apex are configured', () => {
    expect(
      inferWwwApexCookieDomain(['www.sehamlatino.co', 'sehamlatino.co', 'admin.sehamlatino.co']),
    ).toBe('sehamlatino.co')
  })

  it('does not infer a domain for a single host', () => {
    expect(inferWwwApexCookieDomain(['sehamlatino.co'])).toBeUndefined()
  })

  it('prefers explicit COOKIE_DOMAIN over inference', () => {
    expect(
      resolveStudentCookieDomain(
        env({
          COOKIE_DOMAIN: '.sehamlatino.co',
          FRONTEND_URL: 'https://www.sehamlatino.co',
          TRUSTED_ORIGINS: ['https://sehamlatino.co'],
        }),
      ),
    ).toBe('sehamlatino.co')
  })

  it('auto-shares cookies across www and apex when both appear in env URLs', () => {
    expect(
      resolveStudentCookieDomain(
        env({
          SERVER_URL: 'https://sehamlatino.co',
          FRONTEND_URL: 'https://www.sehamlatino.co',
        }),
      ),
    ).toBe('sehamlatino.co')
  })
})