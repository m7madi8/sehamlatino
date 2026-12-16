'use server'

import { withStaffPayload } from '@/academy-os/actions/staff'
import { safeRevalidate } from '@/academy-os/lib/revalidate'
import { isOwner } from '@/auth/admin-roles'
import { USERS_COLLECTION } from '@/lib/constants'
import { staffAllowlistActive } from '@/lib/staff-allowlist'

export async function createAdministrator(input: {
  email: string
  password: string
  displayName?: string
  role: 'admin' | 'owner'
}) {
  if (staffAllowlistActive()) {
    throw new Error('Additional administrator accounts are disabled.')
  }

  return withStaffPayload(async ({ payload, user }) => {
    if (!isOwner(user)) throw new Error('Only owners may create administrator accounts.')
    if (!input.email.includes('@') || input.password.length < 10) {
      throw new Error('Valid email and password (10+ characters) required.')
    }
    await payload.create({
      collection: USERS_COLLECTION,
      data: {
        email: input.email.trim().toLowerCase(),
        password: input.password,
        displayName: input.displayName?.trim() || undefined,
        role: input.role === 'owner' ? 'owner' : 'admin',
      },
      user,
      overrideAccess: false,
    })

    safeRevalidate('/os/admins')
    return { ok: true as const }
  })
}

export async function updateAdministratorProfile(
  userId: number,
  input: { displayName?: string; role?: 'admin' | 'owner' },
) {
  if (input.role && staffAllowlistActive()) {
    throw new Error('Additional administrator accounts are disabled.')
  }

  return withStaffPayload(async ({ payload, user }) => {
    if (userId === user.id && input.role) {
      throw new Error('You cannot change your own role here.')
    }
    await payload.update({
      collection: USERS_COLLECTION,
      id: userId,
      data: {
        displayName: input.displayName?.trim() || undefined,
        ...(input.role ? { role: input.role } : {}),
      },
      user,
      overrideAccess: false,
    })
    safeRevalidate('/os/admins')
    return { ok: true as const }
  })
}