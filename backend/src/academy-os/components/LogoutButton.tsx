'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { t, type OsLocale } from '@/academy-os/i18n/messages'

export function LogoutButton({ locale }: { locale: OsLocale }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  return (
    <button
      type="button"
      className="aos-btn aos-btn--sm"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        try {
          await fetch('/os/api/auth/logout', { method: 'POST' })
          router.push('/os/login')
          router.refresh()
        } finally {
          setBusy(false)
        }
      }}
    >
      {t(locale, 'signOut')}
    </button>
  )
}