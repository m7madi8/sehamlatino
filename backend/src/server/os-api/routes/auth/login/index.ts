import { USERS_COLLECTION } from '@/lib/constants'
import { proxyPayloadCollectionPost } from '@/lib/payload-proxy'
import { resolveOsLoginEmail } from '@/lib/staff-allowlist'

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { email?: string; password?: string }
  if (!body.password) {
    return Response.json({ message: 'Invalid credentials' }, { status: 400 })
  }

  const email = resolveOsLoginEmail(body.email)
  if (!email) {
    return Response.json({ message: 'Invalid credentials' }, { status: 401 })
  }

  return proxyPayloadCollectionPost(request, USERS_COLLECTION, 'login', {
    email,
    password: body.password,
  })
}
