'use client'

import { Languages } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useTransition } from 'react'

import { t, type OsLocale } from '@/academy-os/i18n/messages'

export function LocaleSwitch({ locale }: { locale: OsLocale }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const next: OsLocale = locale === 'ar' ? 'en' : 'ar'
  const nextLabel = next === 'en' ? 'English' : 'العربية'

  return (
    <button
      type="button"
      className="os-locale-switch"
      disabled={pending}
      aria-label={`${nextLabel} — ${t(locale, 'switchLanguage')}`}
      onClick={() =>
        start(async () => {
          await fetch('/os/api/locale', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ locale: next }),
          })
          router.refresh()
        })
      }
    >
      <Languages size={16} aria-hidden />
      <span className="os-locale-switch__label" lang={next}>
        {nextLabel}
      </span>
    </button>
  )
}
