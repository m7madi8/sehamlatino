import { USERS_COLLECTION } from '@/lib/constants'
import { proxyPayloadCollectionPost } from '@/lib/payload-proxy'

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { email?: string; password?: string }
  if (!body.email || !body.password) {
    return Response.json({ message: 'Invalid credentials' }, { status: 400 })
  }
  return proxyPayloadCollectionPost(request, USERS_COLLECTION, 'login', {
    email: body.email,
    password: body.password,
  })
}