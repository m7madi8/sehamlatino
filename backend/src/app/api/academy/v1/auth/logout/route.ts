import { jsonOk } from '@/lib/api-response'
import { logoutStudentCookie } from '@/lib/academy-auth'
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
  const cookie = logoutStudentCookie(payload)
  const session = await requireStudentFromRequest(request)

  if (!(session instanceof Response) && session.student) {
    await recordSecurityAudit(payload, 'student_logout', {
      actorType: 'student',
      actorId: session.student.id,
    })
  }

  return jsonOk({ message: 'Signed out.' }, 200, { 'Set-Cookie': cookie })
}

function jsonErrorOrigin() {
  return Response.json({ error: 'Origin not allowed.' }, { status: 403 })
}