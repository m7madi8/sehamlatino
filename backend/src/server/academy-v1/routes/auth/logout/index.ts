import { logoutStudentClearCookies } from '@/lib/academy-auth'
import { getPayloadInstance } from '@/lib/payload-proxy'
import { isOriginAllowed } from '@/lib/request-security'
import { requireStudentFromRequest } from '@/auth/policies'
import { recordSecurityAudit } from '@/services/audit-log'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  if (!isOriginAllowed(request)) {
    return jsonErrorOrigin()
  }

  const payload = await getPayloadInstance()
  const clearCookies = logoutStudentClearCookies(payload)
  const session = await requireStudentFromRequest(request)

  if (!(session instanceof Response) && session.student) {
    await recordSecurityAudit(payload, 'student_logout', {
      actorType: 'student',
      actorId: session.student.id,
    })
  }

  const headers = new Headers({
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json',
  })
  for (const cookie of clearCookies) {
    headers.append('Set-Cookie', cookie)
  }

  return Response.json({ message: 'Signed out.' }, { status: 200, headers })
}

function jsonErrorOrigin() {
  return Response.json(
    { error: 'Origin not allowed.', code: 'cors_forbidden' },
    {
      status: 403,
      headers: { 'Cache-Control': 'no-store' },
    },
  )
}