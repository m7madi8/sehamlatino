import React from 'react'

import { AdminShellWithPath } from '@/academy-os/components/AdminShellWithPath'
import { requireAdminSession } from '@/academy-os/auth/session'

export default async function AcademyOsConsoleLayout({ children }: { children: React.ReactNode }) {
  const { user, locale } = await requireAdminSession()

  return (
    <AdminShellWithPath locale={locale} userEmail={user.email}>
      {children}
    </AdminShellWithPath>
  )
}