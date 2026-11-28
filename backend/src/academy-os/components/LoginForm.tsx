'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { t, type OsLocale } from '@/academy-os/i18n/messages'

export function LoginForm({ locale }: { locale: OsLocale }) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  return (
    <form
      className="aos-login-card"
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
      <h1 className="aos-h1">{t(locale, 'loginTitle')}</h1>
      <p className="aos-lead">{t(locale, 'loginSubtitle')}</p>
      <label className="aos-field">
        <span>{t(locale, 'email')}</span>
        <input name="email" type="email" autoComplete="username" required />
      </label>
      <label className="aos-field">
        <span>{t(locale, 'password')}</span>
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {error ? <p className="aos-status" role="alert">{error}</p> : null}
      <button type="submit" className="aos-btn" disabled={busy} style={{ width: '100%', justifyContent: 'center' }}>
        {t(locale, 'signIn')}
      </button>
    </form>
  )
}