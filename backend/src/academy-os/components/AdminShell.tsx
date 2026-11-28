import React from 'react'

import { Sidebar } from '@/academy-os/components/Sidebar'
import { Topbar } from '@/academy-os/components/Topbar'
import type { OsLocale } from '@/academy-os/i18n/messages'

type Props = {
  locale: OsLocale
  activePath: string
  userEmail: string
  children: React.ReactNode
}

export function AdminShell({ locale, activePath, userEmail, children }: Props) {
  return (
    <div className="aos-shell">
      <Sidebar locale={locale} activePath={activePath} />
      <div className="aos-main">
        <Topbar locale={locale} userEmail={userEmail} />
        <main className="aos-workspace">{children}</main>
      </div>
    </div>
  )
}