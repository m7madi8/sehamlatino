'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { BrandMark } from '@/academy-os/components/BrandMark'
import { t, type OsLocale } from '@/academy-os/i18n/messages'

export function LoginForm({ locale }: { locale: OsLocale }) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  return (
    <div className="aos-login-card">
      <BrandMark locale={locale} variant="login" />
      <p className="aos-login-product">{t(locale, 'loginProduct')}</p>
      <form
        className="aos-login-form"
        onSubmit={async (e) => {
          e.preventDefault()
          setError(null)
          setBusy(true)
          const fd = new FormData(e.currentTarget)
          const email = String(fd.get('email') ?? '')
          const password = String(fd.get('password') ?? '')
          try {
            const res = await fetch('/os/api/auth/login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email, password }),
            })
            if (!res.ok) {
              setError(t(locale, 'invalidCredentials'))
              return
            }
            router.push('/os')
            router.refresh()
          } catch {
            setError(t(locale, 'error'))
          } finally {
            setBusy(false)
          }
        }}
      >
        <h1 className="aos-h1 aos-login-title">{t(locale, 'loginTitle')}</h1>
        <p className="aos-lead">{t(locale, 'loginSubtitle')}</p>
        <label className="aos-field">
          <span>{t(locale, 'email')}</span>
          <input name="email" type="email" autoComplete="username" required disabled={busy} />
        </label>
        <label className="aos-field">
          <span>{t(locale, 'password')}</span>
          <div className="aos-field-password">
            <input
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              disabled={busy}
            />
            <button
              type="button"
              className="aos-btn aos-btn--ghost aos-btn--sm"
              onClick={() => setShowPassword((v) => !v)}
              aria-pressed={showPassword}
            >
              {t(locale, showPassword ? 'hidePassword' : 'showPassword')}
            </button>
          </div>
        </label>
        {error ? (
          <p className="aos-status" role="alert">
            {error}
          </p>
        ) : null}
        <button type="submit" className="aos-btn" disabled={busy} style={{ width: '100%', justifyContent: 'center' }}>
          {busy ? t(locale, 'loading') : t(locale, 'signIn')}
        </button>
      </form>
    </div>
  )
}