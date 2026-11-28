import { jwtVerify } from 'jose'
import type { Payload } from 'payload'
import { parseCookies } from 'payload/shared'

import { STUDENT_COOKIE_PREFIX, STUDENTS_COLLECTION } from '@/lib/constants'
import type { Student } from '@/payload-types'

const STUDENT_TOKEN_COOKIE = `${STUDENT_COOKIE_PREFIX}-token`

export function getStudentSessionToken(headers: Headers): string | null {
  const cookies = parseCookies(headers)
  return cookies.get(STUDENT_TOKEN_COOKIE) ?? null
}

/** Authenticate a student from the isolated academy session cookie (not the admin cookie). */
export async function authenticateStudentFromHeaders(
  payload: Payload,
  headers: Headers,
): Promise<Student | null> {
  const token = getStudentSessionToken(headers)
  if (!token) return null

  try {
    const secretKey = new TextEncoder().encode(payload.secret)
    const { payload: decoded } = await jwtVerify(token, secretKey)

    if (decoded.collection !== STUDENTS_COLLECTION) return null
    const id = decoded.id
    if (typeof id !== 'number' && typeof id !== 'string') return null

    const student = await payload.findByID({
      collection: STUDENTS_COLLECTION,
      id,
      depth: 0,
      overrideAccess: true,
    })

    if (!student || student.accountStatus === 'suspended') return null
    return student as Student
  } catch {
    return null
  }
}