import { cookies } from 'next/headers'

const LOCALE_COOKIE = 'aos-locale'

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { locale?: string }
  const locale = body.locale === 'en' ? 'en' : 'ar'
  const jar = await cookies()
  jar.set(LOCALE_COOKIE, locale, {
    httpOnly: false,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  })
  return Response.json({ locale })
}