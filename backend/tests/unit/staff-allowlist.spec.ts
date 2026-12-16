// @vitest-environment node
import { APIError } from 'payload'
import { afterEach, describe, expect, it } from 'vitest'

import { rejectUndesignatedStaffLogin, rejectUndesignatedStaffMe } from '@/hooks/users'
import {
  assertDedicatedStaffEmail,
  assertStaffPassword,
  designatedStaffEmail,
  isDesignatedStaffEmail,
  MIN_STAFF_PASSWORD_LENGTH,
  resolveOsLoginEmail,
  staffAllowlistActive,
  TRIAL_STAFF_EMAIL,
} from '@/lib/staff-allowlist'
import type { User } from '@/payload-types'

const previous = {
  APP_ENV: process.env.APP_ENV,
  ACADEMY_OS_LOGIN_EMAIL: process.env.ACADEMY_OS_LOGIN_EMAIL,
}

afterEach(() => {
  process.env.APP_ENV = previous.APP_ENV
  if (previous.ACADEMY_OS_LOGIN_EMAIL === undefined) delete process.env.ACADEMY_OS_LOGIN_EMAIL
  else process.env.ACADEMY_OS_LOGIN_EMAIL = previous.ACADEMY_OS_LOGIN_EMAIL
})

const env = (email?: string, appEnv = 'development') => ({
  APP_ENV: appEnv,
  ACADEMY_OS_LOGIN_EMAIL: email,
})

describe('designated staff login', () => {
  it('ignores an email supplied by the browser', () => {
    const local = env('seham@example.com')
    expect(resolveOsLoginEmail('attacker@example.com', local)).toBe('seham@example.com')
    expect(resolveOsLoginEmail(undefined, local)).toBe('seham@example.com')
    expect(resolveOsLoginEmail('admin@seham.local', local)).toBe('seham@example.com')
  })

  it('refuses login when the dedicated account is not configured', () => {
    expect(resolveOsLoginEmail('admin@seham.local', env(undefined))).toBeNull()
    expect(designatedStaffEmail({ APP_ENV: 'development' })).toBeNull()
  })

  it('matches only the designated address', () => {
    const local = env('Seham@Example.com')
    expect(isDesignatedStaffEmail('seham@example.com', local)).toBe(true)
    expect(isDesignatedStaffEmail('other@example.com', local)).toBe(false)
    expect(isDesignatedStaffEmail(TRIAL_STAFF_EMAIL, local)).toBe(false)
  })

  it('keeps the allowlist off for the automated test process', () => {
    expect(staffAllowlistActive(env('seham@example.com', 'test'))).toBe(false)
    expect(staffAllowlistActive(env('seham@example.com', 'development'))).toBe(true)
    expect(staffAllowlistActive(env('seham@example.com', 'production'))).toBe(true)
  })

  it('refuses to create or modify the trial account from the staff script', () => {
    expect(() => assertDedicatedStaffEmail(null)).toThrow(/ACADEMY_OS_LOGIN_EMAIL is required/)
    expect(() => assertDedicatedStaffEmail(TRIAL_STAFF_EMAIL)).toThrow(/trial staff account/)
    expect(assertDedicatedStaffEmail('seham@example.com')).toBe('seham@example.com')
  })

  it('rejects a short staff password without echoing it', () => {
    expect(() => assertStaffPassword('short-password')).toThrow(
      new RegExp(String(MIN_STAFF_PASSWORD_LENGTH)),
    )
    expect(() => assertStaffPassword('x'.repeat(MIN_STAFF_PASSWORD_LENGTH))).not.toThrow()
  })
})

describe('payload staff session gates', () => {
  const other = { id: 2, email: 'other@example.com', role: 'owner' } as User
  const designated = { id: 1, email: 'seham@example.com', role: 'owner' } as User

  it('blocks another staff login, session, and refresh while the allowlist is active', () => {
    process.env.APP_ENV = 'development'
    process.env.ACADEMY_OS_LOGIN_EMAIL = 'seham@example.com'

    expect(() =>
      rejectUndesignatedStaffLogin({ user: other } as Parameters<typeof rejectUndesignatedStaffLogin>[0]),
    ).toThrow(APIError)
    expect(() =>
      rejectUndesignatedStaffMe({ user: other } as Parameters<typeof rejectUndesignatedStaffMe>[0]),
    ).toThrow(APIError)

    expect(
      rejectUndesignatedStaffLogin({
        user: designated,
      } as Parameters<typeof rejectUndesignatedStaffLogin>[0]),
    ).toBe(designated)
  })

  it('does not apply the allowlist inside the test process', () => {
    process.env.APP_ENV = 'test'
    process.env.ACADEMY_OS_LOGIN_EMAIL = 'seham@example.com'
    expect(
      rejectUndesignatedStaffLogin({
        user: other,
      } as Parameters<typeof rejectUndesignatedStaffLogin>[0]),
    ).toBe(other)
  })
})
