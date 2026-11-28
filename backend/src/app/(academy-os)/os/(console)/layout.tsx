import React from 'react'

import { AdminShellWithPath } from '@/academy-os/components/AdminShellWithPath'
import { requireAdminSession } from '@/academy-os/auth/session'

export default async function AcademyOsConsoleLayout({ children }: { children: React.ReactNode }) {
  const { user, locale } = await requireAdminSession()

  return (
    <AdminShellWithPath
      locale={locale}
      userEmail={user.email}
      displayName={user.displayName?.trim() || user.email}
    >
      {children}
    </AdminShellWithPath>
  )
}