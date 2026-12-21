// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { logoutStudentClearCookies } from '@/lib/academy-auth'

describe('logoutStudentClearCookies', () => {
  it('returns domain-scoped and host-only expirations when a cookie domain is configured', () => {
    const payload = {
      collections: {
        students: {
          config: {
            auth: {
              tokenExpiration: 3600,
              cookies: {
                secure: true,
                sameSite: 'Lax' as const,
                domain: 'sehamlatino.co',
              },
            },
          },
        },
      },
    }

    const cookies = logoutStudentClearCookies(payload as never)
    expect(cookies).toHaveLength(2)
  })
})