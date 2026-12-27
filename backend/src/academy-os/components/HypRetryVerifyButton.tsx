'use client'

import { useState } from 'react'

import { staffRetryHypReturnEvidenceVerify } from '@/academy-os/actions/hyp-payments'
import { Button } from '@/academy-os/components/ui/Button'
import { t, type OsLocale } from '@/academy-os/i18n/messages'
import { isStaffActionFail } from '@/academy-os/lib/staff-action-result'

export function HypRetryVerifyButton({
  evidenceId,
  locale,
}: {
  evidenceId: number
  locale: OsLocale
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [auditReason, setAuditReason] = useState('')

  return (
    <form
      className="os-stack os-stack--sm"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError(null)
        try {
          const result = await staffRetryHypReturnEvidenceVerify(evidenceId, auditReason)
          if (isStaffActionFail(result)) {
            setError(result.error)
            return
          }
          setError(null)
        } catch (err) {
          setError(err instanceof Error ? err.message : t(locale, 'error'))
        } finally {
          setBusy(false)
        }
      }}
    >
      <label className="os-field">
        <span className="os-field__label">{t(locale, 'hypEvidenceAuditReason')}</span>
        <input
          className="os-input"
          required
          minLength={8}
          value={auditReason}
          onChange={(e) => setAuditReason(e.target.value)}
          disabled={busy}
        />
      </label>
      <Button type="submit" variant="secondary" size="sm" loading={busy}>
        {t(locale, 'hypEvidenceRetryVerify')}
      </Button>
      {error ? (
        <span className="os-field__error" role="status">
          {error}
        </span>
      ) : null}
    </form>
  )
}