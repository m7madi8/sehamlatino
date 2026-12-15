import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { cache } from 'react'

import { resolveAdminFromRequest } from '@/lib/admin-request'
import { getPayloadInstance } from '@/lib/payload-proxy'
import type { User } from '@/payload-types'

import type { OsLocale } from '../i18n/messages'

const LOCALE_COOKIE = 'aos-locale'

export const getOsLocale = cache(async (): Promise<OsLocale> => {
  const c = (await cookies()).get(LOCALE_COOKIE)?.value
  return c === 'en' ? 'en' : 'ar'
})

export const adminRequest = cache(async (): Promise<Request> => {
  const hdrs = await headers()
  const host = hdrs.get('host') ?? '127.0.0.1:3000'
  const proto = hdrs.get('x-forwarded-proto') ?? 'http'
  return new Request(`${proto}://${host}/os`, { headers: hdrs })
})

const getOsPayload = cache(getPayloadInstance)

export const getAdminSession = cache(async (): Promise<{
  payload: Awaited<ReturnType<typeof getPayloadInstance>>
  user: User | null
  locale: OsLocale
}> => {
  const payload = await getOsPayload()
  const user = await resolveAdminFromRequest(payload, await adminRequest())
  const locale = await getOsLocale()
  return { payload, user, locale }
})

export async function requireAdminSession(): Promise<{
  payload: Awaited<ReturnType<typeof getPayloadInstance>>
  user: User
  locale: OsLocale
}> {
  const session = await getAdminSession()
  if (!session.user) redirect('/os/login')
  return { ...session, user: session.user }
}