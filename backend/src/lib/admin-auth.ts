import type { Payload } from 'payload'
import { generatePayloadCookie } from 'payload/shared'

import { isAdminOrOwner } from '@/auth/admin-roles'
import { ADMIN_COOKIE_PREFIX, USERS_COLLECTION } from '@/lib/constants'
import { isDesignatedStaffEmail, staffAllowlistActive } from '@/lib/staff-allowlist'
import type { User } from '@/payload-types'

/** Admin OS login — sets cookie on this host (avoids SERVER_URL proxy cookie mismatch). */
export async function loginAdminWithCookie(
  payload: Payload,
  email: string,
  password: string,
): Promise<Response> {
  const collection = payload.collections[USERS_COLLECTION].config

  try {
    const result = await payload.login({
      collection: USERS_COLLECTION,
      data: { email, password },
    })

    if (!result.token) {
      return Response.json({ message: 'Invalid credentials' }, { status: 401 })
    }

    const user = result.user as User
    if (!isAdminOrOwner(user) || (staffAllowlistActive() && !isDesignatedStaffEmail(user.email))) {
      return Response.json({ message: 'Invalid credentials' }, { status: 401 })
    }

    const cookie = generatePayloadCookie({
      collectionAuthConfig: collection.auth,
      cookiePrefix: ADMIN_COOKIE_PREFIX,
      token: result.token,
    })

    return Response.json(
      { ok: true, email: user.email },
      {
        status: 200,
        headers: {
          'Set-Cookie': cookie,
          'Cache-Control': 'no-store',
        },
      },
    )
  } catch {
    return Response.json({ message: 'Invalid credentials' }, { status: 401 })
  }
}