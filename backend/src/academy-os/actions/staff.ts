'use server'

import { requireAdminSession } from '@/academy-os/auth/session'

export async function withStaffPayload<T>(fn: (ctx: Awaited<ReturnType<typeof requireAdminSession>>) => Promise<T>): Promise<T> {
  const session = await requireAdminSession()
  return fn(session)
}