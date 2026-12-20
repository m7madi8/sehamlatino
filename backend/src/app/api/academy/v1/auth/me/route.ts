import { jsonError, jsonOk } from '@/lib/api-response'
import { maybeRenewStudentSessionCookie } from '@/lib/academy-auth'
import { isPlaceholderName } from '@/lib/google-profile'
import { toStudentPublic } from '@/lib/student-dto'
import { requireActiveStudentFromRequest } from '@/auth/policies'
import { isOriginAllowed } from '@/lib/request-security'

export const dynamic = 'force-dynamic'

const STUDENT_SELF_FIELDS = ['firstName', 'lastName', 'phone', 'preferredLanguage'] as const

export async function GET(request: Request) {
  const session = await requireActiveStudentFromRequest(request)
  if (session instanceof Response) return session

  const extraHeaders: Record<string, string> = {
    'Cache-Control': 'no-store',
  }
  const renewed = await maybeRenewStudentSessionCookie(session.payload, session.student, request)
  if (renewed) {
    extraHeaders['Set-Cookie'] = renewed
  }

  return jsonOk({ student: toStudentPublic(session.student) }, 200, extraHeaders)
}

export async function PATCH(request: Request) {
  if (!isOriginAllowed(request)) {
    return jsonError('Origin not allowed.', 403, 'cors_forbidden')
  }

  const session = await requireActiveStudentFromRequest(request)
  if (session instanceof Response) return session

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const data: Record<string, unknown> = {}

  for (const key of STUDENT_SELF_FIELDS) {
    if (body[key] == null) continue
    if (key === 'firstName' || key === 'lastName') {
      const raw = String(body[key]).trim()
      if (isPlaceholderName(raw)) {
        return jsonError('Please enter your real name.', 400, 'validation_error')
      }
      data[key] = raw
      continue
    }
    data[key] = body[key]
  }

  if (Object.keys(data).length === 0) {
    return jsonError('No updatable fields supplied.', 400, 'validation_error')
  }

  const updated = await session.payload.update({
    collection: 'students',
    id: session.student.id,
    data,
    overrideAccess: false,
    user: session.student,
  })

  return jsonOk({ student: toStudentPublic(updated) })
}