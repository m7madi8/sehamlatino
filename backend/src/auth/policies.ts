import type { PayloadRequest } from 'payload'

import { jsonError } from '@/lib/api-response'
import { getPayloadInstance } from '@/lib/payload-proxy'
import { isDesignatedStaffEmail, staffAllowlistActive } from '@/lib/staff-allowlist'

import { isPrivilegedStaff } from './access-helpers'
import { isOwner } from './admin-roles'
import { resolveStudentFromRequest } from '@/lib/academy-request'

import { resolveStudent } from './student-session'

export async function requireStudent(): Promise<
  { student: NonNullable<Awaited<ReturnType<typeof resolveStudent>>>; payload: Awaited<ReturnType<typeof getPayloadInstance>> } | Response
> {
  const payload = await getPayloadInstance()
  const student = await resolveStudent(payload)

  if (!student) {
    return jsonError('Authentication required.', 401, 'auth_required')
  }

  return { student, payload }
}

export function requireAdmin(req: PayloadRequest): Response | null {
  if (!isPrivilegedStaff(req)) {
    return jsonError('Administrator access required.', 403, 'admin_required')
  }
  return null
}

export function requireOwner(req: PayloadRequest): Response | null {
  const email = req.user && 'email' in req.user ? req.user.email : null
  const allowed =
    isOwner(req.user) &&
    (!staffAllowlistActive() || isDesignatedStaffEmail(typeof email === 'string' ? email : null))
  if (!allowed) {
    return jsonError('Owner access required.', 403, 'owner_required')
  }
  return null
}

export async function requireActiveStudent(): Promise<
  | { student: NonNullable<Awaited<ReturnType<typeof resolveStudent>>>; payload: Awaited<ReturnType<typeof getPayloadInstance>> }
  | Response
> {
  const result = await requireStudent()
  if (result instanceof Response) return result
  if (result.student.accountStatus !== 'active') {
    return jsonError('Account is not active.', 403, 'account_suspended')
  }
  return result
}

/** Route handlers should prefer this — reads cookies from the inbound Request (not `next/headers`). */
export async function requireStudentFromRequest(request: Request): Promise<
  | { student: NonNullable<Awaited<ReturnType<typeof resolveStudentFromRequest>>>; payload: Awaited<ReturnType<typeof getPayloadInstance>> }
  | Response
> {
  const payload = await getPayloadInstance()
  const student = await resolveStudentFromRequest(payload, request)

  if (!student) {
    return jsonError('Authentication required.', 401, 'auth_required')
  }

  return { student, payload }
}

export async function requireActiveStudentFromRequest(request: Request): Promise<
  | { student: NonNullable<Awaited<ReturnType<typeof resolveStudentFromRequest>>>; payload: Awaited<ReturnType<typeof getPayloadInstance>> }
  | Response
> {
  const result = await requireStudentFromRequest(request)
  if (result instanceof Response) return result
  if (result.student.accountStatus !== 'active') {
    return jsonError('Account is not active.', 403, 'account_suspended')
  }
  return result
}

export function assertSameStudent(requestedId: number, studentId: number): Response | null {
  if (requestedId !== studentId) {
    return jsonError('Forbidden.', 403, 'forbidden')
  }
  return null
}

export { isPrivilegedStaff, studentMatchesRequest } from './access-helpers'