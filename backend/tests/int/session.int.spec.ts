import config from '@/payload.config'
import { ADMIN_COOKIE_PREFIX, STUDENT_COOKIE_PREFIX } from '@/lib/constants'
import { getStudentSessionToken } from '@/lib/student-auth-cookie'
import { getPayload, type Payload } from 'payload'

import { describe, it, beforeAll, expect } from 'vitest'

let payload: Payload

describe('Session isolation (Phase 04)', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  it('uses distinct admin and student cookie names', () => {
    expect(`${ADMIN_COOKIE_PREFIX}-token`).toBe('seham-admin-token')
    expect(`${STUDENT_COOKIE_PREFIX}-token`).toBe('seham-student-token')
    expect(payload.config.cookiePrefix).toBe(ADMIN_COOKIE_PREFIX)
  })

  it('student session reader ignores admin cookie namespace', async () => {
    const headers = new Headers({
      cookie: `seham-admin-token=admin-jwt; seham-student-token=student-jwt`,
    })
    expect(getStudentSessionToken(headers)).toBe('student-jwt')
    expect(payload.config.cookiePrefix).toBe(ADMIN_COOKIE_PREFIX)
  })
})