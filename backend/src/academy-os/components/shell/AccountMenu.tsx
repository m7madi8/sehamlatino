'use client'

import { ChevronDown, LogOut, Settings2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useId, useRef, useState } from 'react'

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
  const [signingOut, setSigningOut] = useState(false)
  const router = useRouter()
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const name = displayName || email

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false)
    if (returnFocus) triggerRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!open) return
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()

    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        close(true)
        return
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
      const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])
      if (!items.length) return
      event.preventDefault()
      const index = items.indexOf(document.activeElement as HTMLElement)
      const delta = event.key === 'ArrowDown' ? 1 : -1
      items[(index + delta + items.length) % items.length]?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, close])

  const signOut = useCallback(async () => {
    setSigningOut(true)
    try {
      await fetch('/os/api/auth/logout', { method: 'POST' })
    } finally {
      router.push('/os/login')
      router.refresh()
    }
  }, [router])

  return (
    <div className="os-account" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="os-account__trigger"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${t(locale, 'accountMenuLabel')}: ${name}`}
      >
        <span className="os-account__avatar" aria-hidden>
          {initials(name)}
        </span>
        <span className="os-account__name">{name}</span>
        <ChevronDown className="os-account__chevron" size={14} aria-hidden />
      </button>
      {open ? (
        <div className="os-account__menu" role="menu" id={menuId} ref={menuRef} aria-label={t(locale, 'accountMenuLabel')}>
          <div className="os-account__menu-head" role="presentation">
            <strong>{name}</strong>
            <span dir="ltr">{email}</span>
          </div>
          <Link href="/os/settings" role="menuitem" onClick={() => close(false)}>
            <Settings2 size={16} aria-hidden />
            {t(locale, 'navSettings')}
          </Link>
          <button
            type="button"
            role="menuitem"
            className="is-danger"
            disabled={signingOut}
            onClick={() => void signOut()}
          >
            <LogOut size={16} aria-hidden className="os-flip-rtl" />
            {t(locale, 'signOut')}
          </button>
        </div>
      ) : null}
    </div>
  )
}
