'use client'

import { AdminShell } from '@/academy-os/components/AdminShell'
import type { OsLocale } from '@/academy-os/i18n/messages'

export function AdminShellWithPath({
  locale,
  displayName,
  userEmail,
  children,
}: {
  locale: OsLocale
  displayName: string
  userEmail: string
  children: React.ReactNode
}) {
  return (
    <AdminShell locale={locale} displayName={displayName} userEmail={userEmail}>
      {children}
    </AdminShell>
  )
}