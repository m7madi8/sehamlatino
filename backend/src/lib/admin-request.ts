import type { Payload } from 'payload'

import { isAdminOrOwner } from '@/auth/admin-roles'
import type { User } from '@/payload-types'

export async function resolveAdminFromRequest(
  payload: Payload,
  request: Request,
): Promise<User | null> {
  const auth = await payload.auth({
    headers: request.headers,
    canSetHeaders: false,
  })
  const user = auth.user
  if (!isAdminOrOwner(user)) return null
  return user as User
}