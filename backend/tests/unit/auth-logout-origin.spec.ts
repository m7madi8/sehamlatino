// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { POST as logoutPOST } from '@/app/api/academy/v1/auth/logout/route'

describe('POST /auth/logout origin guard', () => {
  it('returns 403 without Set-Cookie when Origin is not trusted', async () => {
    const res = await logoutPOST(
      new Request('http://localhost:3000/api/academy/v1/auth/logout', {
        method: 'POST',
        headers: {
          origin: 'https://evil.example',
          cookie: 'seham-student-token=fake',
        },
        body: '{}',
      }),
    )
    expect(res.status).toBe(403)
    const body = (await res.json()) as { code?: string }
    expect(body.code).toBe('cors_forbidden')
    if (typeof res.headers.getSetCookie === 'function') {
      expect(res.headers.getSetCookie()).toHaveLength(0)
    } else {
      expect(res.headers.get('set-cookie')).toBeNull()
    }
  })
})