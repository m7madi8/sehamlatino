/** Trial staff row. Kept until the dedicated account is created and its login is verified. */
export const TRIAL_STAFF_EMAIL = 'admin@seham.local'

export const MIN_STAFF_PASSWORD_LENGTH = 16

type Env = {
  APP_ENV?: string
  ACADEMY_OS_LOGIN_EMAIL?: string
  [key: string]: string | undefined
}

/**
 * Automated tests create fixture staff rows. Development and production do not.
 * The bypass is the test process only; it is not a login backdoor.
 */
export function staffAllowlistActive(env: Env = process.env): boolean {
  return env.APP_ENV !== 'test'
}

/** Dedicated Academy OS / Payload admin account. Never falls back to the trial address. */
export function designatedStaffEmail(env: Env = process.env): string | null {
  const email = env.ACADEMY_OS_LOGIN_EMAIL?.trim().toLowerCase()
  return email || null
}

/**
 * Password-only console login. A browser-supplied email is ignored so the
 * request cannot choose a different staff account.
 */
export function resolveOsLoginEmail(_explicit: string | undefined, env: Env = process.env): string | null {
  return designatedStaffEmail(env)
}

export function isDesignatedStaffEmail(email: string | null | undefined, env: Env = process.env): boolean {
  const allowed = designatedStaffEmail(env)
  if (!allowed || !email) return false
  return email.trim().toLowerCase() === allowed
}

export function assertDedicatedStaffEmail(email: string | null): string {
  if (!email) {
    throw new Error('ACADEMY_OS_LOGIN_EMAIL is required.')
  }
  if (email === TRIAL_STAFF_EMAIL) {
    throw new Error(
      'Refusing to create or modify the trial staff account. Set ACADEMY_OS_LOGIN_EMAIL to the dedicated account.',
    )
  }
  return email
}

export function assertStaffPassword(password: string): void {
  if (password.length < MIN_STAFF_PASSWORD_LENGTH) {
    throw new Error(`Staff password must be at least ${MIN_STAFF_PASSWORD_LENGTH} characters.`)
  }
}
