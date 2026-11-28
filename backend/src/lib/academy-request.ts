import type { Payload } from 'payload'

import { authenticateStudentFromHeaders } from '@/lib/student-auth-cookie'
import type { Student } from '@/payload-types'

export async function resolveStudentFromRequest(
  payload: Payload,
  request: Request,
): Promise<Student | null> {
  return authenticateStudentFromHeaders(payload, request.headers)
}