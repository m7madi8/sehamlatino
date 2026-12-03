'use client'

import { AlertCircle, Eye, EyeOff } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useRef, useState, type RefObject } from 'react'

import { Button } from '@/academy-os/components/ui/Button'
import { Field } from '@/academy-os/components/ui/Field'
import { t, type OsLocale } from '@/academy-os/i18n/messages'

export function LoginForm({ locale }: { locale: OsLocale }) {
  const router = useRouter()
  const passwordRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  return (
    <form
      className="os-login__form"
      onSubmit={async (e) => {
        e.preventDefault()
        setError(null)
        setBusy(true)
        const fd = new FormData(e.currentTarget)
        const email = String(fd.get('email') ?? '')
        const password = String(fd.get('password') ?? '')
        let failed = true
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
          failed = false
          router.push('/os')
          router.refresh()
        } catch {
          setError(t(locale, 'error'))
        } finally {
          if (failed) {
            setBusy(false)
            requestAnimationFrame(() => passwordRef.current?.select())
          }
        }
      }}
    >
      <div className="os-live" aria-live="assertive">
        {error ? (
          <p className="os-banner os-banner--error">
            <AlertCircle size={16} aria-hidden />
            <span className="os-banner__text">{error}</span>
          </p>
        ) : null}
      </div>

      <Field id="login-email" label={t(locale, 'email')}>
        <input
          className="os-input"
          name="email"
          type="email"
          dir="ltr"
          autoComplete="username"
          autoFocus
          required
          readOnly={busy}
          aria-invalid={error ? true : undefined}
        />
      </Field>

      <Field id="login-password" label={t(locale, 'password')}>
        <PasswordInput
          inputRef={passwordRef}
          visible={showPassword}
          onToggle={() => setShowPassword((v) => !v)}
          readOnly={busy}
          invalid={Boolean(error)}
          toggleLabel={t(locale, 'showPassword')}
        />
      </Field>

      <Button type="submit" block loading={busy}>
        {t(locale, 'signIn')}
      </Button>
    </form>
  )
}

type PasswordInputProps = {
  id?: string
  'aria-describedby'?: string
  'aria-invalid'?: boolean | 'true' | 'false'
  inputRef: RefObject<HTMLInputElement | null>
  visible: boolean
  onToggle: () => void
  readOnly: boolean
  invalid: boolean
  /** Constant name for a toggle button; the state is conveyed by aria-pressed. */
  toggleLabel: string
}

function PasswordInput({
  id,
  'aria-describedby': describedBy,
  inputRef,
  visible,
  onToggle,
  readOnly,
  invalid,
  toggleLabel,
}: PasswordInputProps) {
  return (
    <div className="os-password">
      <input
        ref={inputRef}
        id={id}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        className="os-input"
        name="password"
        type={visible ? 'text' : 'password'}
        dir="ltr"
        autoComplete="current-password"
        required
        readOnly={readOnly}
      />
      <button
        type="button"
        className="os-icon-btn os-password__toggle"
        onClick={onToggle}
        aria-pressed={visible}
        aria-label={toggleLabel}
        aria-controls={id}
      >
        {visible ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
      </button>
    </div>
  )
}
