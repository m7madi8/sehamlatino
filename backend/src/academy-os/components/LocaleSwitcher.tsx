'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'

import { t, type OsLocale } from '@/academy-os/i18n/messages'

export function LocaleSwitcher({ locale }: { locale: OsLocale }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const next = locale === 'ar' ? 'en' : 'ar'

  return (
    <button
      type="button"
      className="aos-btn aos-btn--ghost aos-btn--sm"
      disabled={pending}
      onClick={() => {
        start(async () => {
          await fetch('/os/api/locale', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ locale: next }),
          })
          router.refresh()
        })
      }}
    >
      {locale === 'ar' ? t(locale, 'localeEn') : t(locale, 'localeAr')}
    </button>
  )
}