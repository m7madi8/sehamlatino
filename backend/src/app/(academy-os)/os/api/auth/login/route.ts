import { USERS_COLLECTION } from '@/lib/constants'
import { proxyPayloadCollectionPost } from '@/lib/payload-proxy'

function resolveLoginEmail(explicit?: string): string | null {
  const trimmed = explicit?.trim()
  if (trimmed) return trimmed

  const fromEnv = process.env.ACADEMY_OS_LOGIN_EMAIL?.trim()
  if (fromEnv) return fromEnv

  return 'admin@seham.local'
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { email?: string; password?: string }
  if (!body.password) {
    return Response.json({ message: 'Invalid credentials' }, { status: 400 })
  }

  const email = resolveLoginEmail(body.email)
  if (!email) {
    return Response.json({ message: 'Invalid credentials' }, { status: 401 })
  }

  return proxyPayloadCollectionPost(request, USERS_COLLECTION, 'login', {
    email,
    password: body.password,
  })
}
