import { jsonError, jsonOk } from '@/lib/api-response'
import { requireActiveStudentFromRequest } from '@/auth/policies'
import { STUDENTS_COLLECTION } from '@/lib/constants'
import { validatePassword } from '@/lib/password-policy'
import { isOriginAllowed } from '@/lib/request-security'
import { recordSecurityAudit } from '@/services/audit-log'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  if (!isOriginAllowed(request)) {
    return jsonError('Origin not allowed.', 403, 'cors_forbidden')
  }

  const session = await requireActiveStudentFromRequest(request)
  if (session instanceof Response) return session

  if (session.student.googleSubject) {
    return jsonError('This account signs in with Google.', 400, 'google_password_managed')
  }

  const body = (await request.json().catch(() => ({}))) as {
    currentPassword?: string
    newPassword?: string
  }
  const currentPassword = String(body.currentPassword || '')
  const newPassword = String(body.newPassword || '')
  if (!currentPassword || !newPassword) {
    return jsonError('Current and new password are required.', 400, 'validation_error')
  }

  const passwordCheck = validatePassword(newPassword)
  if (!passwordCheck.valid) {
    return jsonError(passwordCheck.message ?? 'Invalid password.', 400, 'weak_password')
  }

  try {
    await session.payload.login({
      collection: STUDENTS_COLLECTION,
      data: { email: session.student.email, password: currentPassword },
    })
  } catch {
    return jsonError('Current password is incorrect.', 401, 'auth_failed')
  }

  await session.payload.update({
    collection: STUDENTS_COLLECTION,
    id: session.student.id,
    data: { password: newPassword },
    overrideAccess: true,
  })

  await recordSecurityAudit(session.payload, 'student_password_changed', {
    actorType: 'student',
    actorId: session.student.id,
    subjectType: 'student',
    subjectId: session.student.id,
  })

  return jsonOk({ ok: true })
}
