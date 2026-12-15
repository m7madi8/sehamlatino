import { jsonError, jsonOk } from '@/lib/api-response'
import { isPlaceholderName } from '@/lib/google-profile'
import { toStudentPublic } from '@/lib/student-dto'
import { requireActiveStudent } from '@/auth/policies'
import { isOriginAllowed } from '@/lib/request-security'

export const dynamic = 'force-dynamic'

const STUDENT_SELF_FIELDS = ['firstName', 'lastName', 'phone', 'preferredLanguage'] as const

export async function GET() {
  const session = await requireActiveStudent()
  if (session instanceof Response) return session
  return jsonOk({ student: toStudentPublic(session.student) })
}

export async function PATCH(request: Request) {
  if (!isOriginAllowed(request)) {
    return jsonError('Origin not allowed.', 403, 'cors_forbidden')
  }

  const session = await requireActiveStudent()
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