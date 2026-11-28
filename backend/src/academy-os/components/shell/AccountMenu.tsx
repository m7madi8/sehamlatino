'use client'

import { ChevronDown, Globe, LogOut, Settings2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useRef, useState, useTransition } from 'react'

import { t, type OsLocale } from '@/academy-os/i18n/messages'

type Props = {
  locale: OsLocale
  displayName: string
  email: string
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase()
  return name.slice(0, 2).toUpperCase() || '?'
}

export function AccountMenu({ locale, displayName, email }: Props) {
  const [open, setOpen] = useState(false)
  const router = useRouter()
  const [pending, start] = useTransition()
  const ref = useRef<HTMLDivElement>(null)

  const signOut = useCallback(async () => {
    await fetch('/os/api/auth/logout', { method: 'POST' })
    router.push('/os/login')
    router.refresh()
  }, [router])

  return (
    <div className="os-account" ref={ref}>
      <button
        type="button"
        className="os-account__trigger"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="os-account__avatar" aria-hidden>
          {initials(displayName || email)}
        </span>
        <span className="os-account__meta">
          <strong>{displayName || email}</strong>
          <small>{t(locale, 'loginProduct')}</small>
        </span>
        <ChevronDown size={16} style={{ opacity: 0.5, flexShrink: 0 }} />
      </button>
      {open ? (
        <div className="os-account__menu" role="menu">
          <button
            type="button"
            role="menuitem"
            disabled={pending}
            onClick={() => {
              start(async () => {
                const next = locale === 'ar' ? 'en' : 'ar'
                await fetch('/os/api/locale', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ locale: next }),
                })
                setOpen(false)
                router.refresh()
              })
            }}
          >
            <Globe size={16} />
            {locale === 'ar' ? t(locale, 'localeEn') : t(locale, 'localeAr')}
          </button>
          <Link href="/os/settings" role="menuitem" onClick={() => setOpen(false)}>
            <Settings2 size={16} />
            {t(locale, 'navSettings')}
          </Link>
          <Link href="/admin" role="menuitem" onClick={() => setOpen(false)}>
            <Settings2 size={16} />
            {t(locale, 'navAdvancedAdmin')}
          </Link>
          <button type="button" role="menuitem" onClick={() => void signOut()}>
            <LogOut size={16} />
            {t(locale, 'signOut')}
          </button>
        </div>
      ) : null}
    </div>
  )
}