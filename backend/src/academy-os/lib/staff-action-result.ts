export type StaffActionOk = { ok: true }
export type StaffActionFail = { ok: false; error: string }
export type StaffActionResult = StaffActionOk | StaffActionFail

export function staffActionFailure(err: unknown): StaffActionFail {
  const raw = err instanceof Error ? err.message : String(err ?? '')
  if (/timeout exceeded when trying to connect/i.test(raw) || /ECONNRESET|ETIMEDOUT|ECONNREFUSED/i.test(raw)) {
    return { ok: false, error: 'Database connection timed out. Retry the same action.' }
  }
  if (/password|connection string|DATABASE_|PAYLOAD_SECRET|HYP_/i.test(raw)) {
    return { ok: false, error: 'The request could not be completed. Please retry.' }
  }
  const message = raw.trim()
  return { ok: false, error: message || 'The request could not be completed. Please retry.' }
}

export function isStaffActionFail(value: unknown): value is StaffActionFail {
  return Boolean(
    value &&
      typeof value === 'object' &&
      'ok' in value &&
      (value as { ok?: unknown }).ok === false &&
      'error' in value,
  )
}
