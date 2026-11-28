import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'

import { resolveAdminFromRequest } from '@/lib/admin-request'
import { getPayloadInstance } from '@/lib/payload-proxy'
import type { User } from '@/payload-types'

import type { OsLocale } from '../i18n/messages'

const LOCALE_COOKIE = 'aos-locale'

export async function getOsLocale(): Promise<OsLocale> {
  const c = (await cookies()).get(LOCALE_COOKIE)?.value
  return c === 'en' ? 'en' : 'ar'
}

export async function adminRequest(): Promise<Request> {
  const hdrs = await headers()
  const host = hdrs.get('host') ?? '127.0.0.1:3000'
  const proto = hdrs.get('x-forwarded-proto') ?? 'http'
  return new Request(`${proto}://${host}/os`, { headers: hdrs })
}

export async function getAdminSession(): Promise<{ payload: Awaited<ReturnType<typeof getPayloadInstance>>; user: User | null; locale: OsLocale }> {
  const payload = await getPayloadInstance()
  const user = await resolveAdminFromRequest(payload, await adminRequest())
  const locale = await getOsLocale()
  return { payload, user, locale }
}

export async function requireAdminSession(): Promise<{
  payload: Awaited<ReturnType<typeof getPayloadInstance>>
  user: User
  locale: OsLocale
}> {
  const session = await getAdminSession()
  if (!session.user) redirect('/os/login')
  return { ...session, user: session.user }
}