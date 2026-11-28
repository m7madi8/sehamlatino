import { SignJWT } from 'jose'
const JWT_AUTH_VERSION = 1

import { STUDENT_COOKIE_PREFIX, STUDENTS_COLLECTION } from '@/lib/constants'
import type { Payload } from 'payload'

/** Test-only helper: mint a valid Payload student JWT when Vitest jsdom breaks payload.login(). */
export async function mintStudentSessionCookie(
  payload: Payload,
  student: { id: number; email: string },
): Promise<string> {
  const secretKey = new TextEncoder().encode(payload.secret)
  const token = await new SignJWT({
    id: student.id,
    collection: STUDENTS_COLLECTION,
    email: student.email,
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT', authVersion: JWT_AUTH_VERSION })
    .setExpirationTime('2h')
    .sign(secretKey)

  return `${STUDENT_COOKIE_PREFIX}-token=${token}; Path=/; HttpOnly`
}