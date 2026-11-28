'use client'

import { usePathname } from 'next/navigation'

import { AdminShell } from '@/academy-os/components/AdminShell'
import type { OsLocale } from '@/academy-os/i18n/messages'

export function AdminShellWithPath({
  locale,
  userEmail,
  children,
}: {
  locale: OsLocale
  userEmail: string
  children: React.ReactNode
}) {
  const pathname = usePathname() ?? '/os'
  return (
    <AdminShell locale={locale} activePath={pathname} userEmail={userEmail}>
      {children}
    </AdminShell>
  )
}