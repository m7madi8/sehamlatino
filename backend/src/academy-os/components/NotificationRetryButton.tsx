'use client'

import { useState } from 'react'

import { retryNotification } from '@/academy-os/actions/gifts'
import { Button } from '@/academy-os/components/ui/Button'
import { t, type OsLocale } from '@/academy-os/i18n/messages'

export function NotificationRetryButton({ id, locale }: { id: number; locale: OsLocale }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError(false)
        try {
          const result = await retryNotification(id)
          if (!result.ok) setError(true)
        } catch {
          setError(true)
        } finally {
          setBusy(false)
        }
      }}
    >
      <Button type="submit" variant="secondary" size="sm" loading={busy}>
        {t(locale, 'retrySend')}
      </Button>
      {error ? (
        <span className="os-field__error" role="status">
          {t(locale, 'error')}
        </span>
      ) : null}
    </form>
  )
}
