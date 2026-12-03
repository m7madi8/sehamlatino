import { cookies } from 'next/headers'
import React from 'react'

import { requireAdminSession } from '@/academy-os/auth/session'
import { OsShell, RAIL_COOKIE } from '@/academy-os/components/shell/OsShell'

export default async function AcademyOsConsoleLayout({ children }: { children: React.ReactNode }) {
  const { user, locale } = await requireAdminSession()
  const railCollapsed = (await cookies()).get(RAIL_COOKIE)?.value === '1'

  return (
    <OsShell
      locale={locale}
      email={user.email}
      displayName={user.displayName?.trim() || user.email}
      initialCollapsed={railCollapsed}
    >
      {children}
    </OsShell>
  )
}
