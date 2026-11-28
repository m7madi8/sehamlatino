import type { Payload, PayloadRequest } from 'payload'
import { headers as getHeaders } from 'next/headers'

import type { Student } from '@/payload-types'

import { isAdminUser } from './admin-roles'

export type AuthSurface = 'student' | 'admin' | 'none'

export function isStudentUser(user: PayloadRequest['user'] | null | undefined): user is Student {
  return Boolean(user && 'accountStatus' in user)
}

export async function buildPayloadRequest(payload: Payload): Promise<PayloadRequest> {
  const headersList = await getHeaders()
  const headers: Record<string, string> = {}
  headersList.forEach((value, key) => {
    headers[key] = value
  })

  return {
    payload,
    headers,
    t: (key: string) => key,
    i18n: { t: (key: string) => key },
    context: {},
    user: null,
  } as unknown as PayloadRequest
}

/** Resolve student from `seham-student-token` (isolated from `seham-admin-token`). */
export async function resolveStudent(payload: Payload): Promise<Student | null> {
  const headersList = await getHeaders()
  const headers = new Headers()
  headersList.forEach((value, key) => headers.set(key, value))

  const { authenticateStudentFromHeaders } = await import('@/lib/student-auth-cookie')
  return authenticateStudentFromHeaders(payload, headers)
}

export function detectAuthSurface(user: PayloadRequest['user'] | null | undefined): AuthSurface {
  if (isStudentUser(user)) return 'student'
  if (isAdminUser(user)) return 'admin'
  return 'none'
}