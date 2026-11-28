import type { Payload, PayloadRequest } from 'payload'
import { generateExpiredPayloadCookie, generatePayloadCookie } from 'payload/shared'

import { STUDENT_COOKIE_PREFIX, STUDENTS_COLLECTION } from '@/lib/constants'
import { AUTH_GENERIC_MSG } from '@/lib/api-response'
import { toStudentPublic } from '@/lib/student-dto'
import type { Student } from '@/payload-types'

export function headersFromRequest(request: Request): Headers {
  return request.headers
}

export async function buildAuthRequest(payload: Payload, request: Request): Promise<PayloadRequest> {
  const headers: Record<string, string> = {}
  request.headers.forEach((value, key) => {
    headers[key] = value
  })

  return {
    payload,
    headers,
    user: null,
    context: {},
    t: (key: string) => key,
    i18n: { t: (key: string) => key },
    query: {},
    routeParams: {},
  } as unknown as PayloadRequest
}

export async function loginStudentWithCookie(
  payload: Payload,
  request: Request,
  email: string,
  password: string,
): Promise<{ response: Response; student: Student | null }> {
  const collection = payload.collections[STUDENTS_COLLECTION].config
  void request
  try {
    const result = await payload.login({
      collection: STUDENTS_COLLECTION,
      data: { email, password },
    })

    if (!result.token) {
      return {
        response: Response.json({ error: AUTH_GENERIC_MSG }, { status: 401 }),
        student: null,
      }
    }

    const cookie = generatePayloadCookie({
      collectionAuthConfig: collection.auth,
      cookiePrefix: STUDENT_COOKIE_PREFIX,
      token: result.token,
    })

    const student = result.user as Student
    if (student.accountStatus === 'suspended') {
      return {
        response: Response.json({ error: 'Account is not active.' }, { status: 403 }),
        student: null,
      }
    }

    return {
      response: Response.json(
        { student: toStudentPublic(student) },
        {
          status: 200,
          headers: {
            'Set-Cookie': cookie,
            'Cache-Control': 'no-store',
          },
        },
      ),
      student,
    }
  } catch {
    return {
      response: Response.json({ error: AUTH_GENERIC_MSG }, { status: 401 }),
      student: null,
    }
  }
}

export function logoutStudentCookie(payload: Payload): string {
  const collection = payload.collections[STUDENTS_COLLECTION].config
  return generateExpiredPayloadCookie({
    collectionAuthConfig: collection.auth,
    cookiePrefix: STUDENT_COOKIE_PREFIX,
  })
}