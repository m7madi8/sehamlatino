import React, { Suspense } from 'react'

import { requireAdminSession } from '@/academy-os/auth/session'
import { OsNavBadges } from '@/academy-os/components/shell/OsNavBadges'
import { OsShell } from '@/academy-os/components/shell/OsShell'

export default async function AcademyOsConsoleLayout({ children }: { children: React.ReactNode }) {
  const { user, locale } = await requireAdminSession()

  return (
    <OsShell
      locale={locale}
      email={user.email}
      displayName={user.displayName?.trim() || user.email}
      badgesSlot={
        <Suspense fallback={null}>
          <OsNavBadges />
        </Suspense>
      }
    >
      {children}
    </OsShell>
  )
}
