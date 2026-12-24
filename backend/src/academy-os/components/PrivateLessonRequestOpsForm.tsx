'use client'

import { useState, useTransition } from 'react'

import {
  plrAmendApproval,
  plrApprove,
  plrMarkContacted,
  plrReject,
  plrSaveAgreement,
  plrSaveInternalNotes,
  plrStartReview,
} from '@/academy-os/actions/private-lessons'
import type { OsLocale } from '@/academy-os/i18n/messages'
import { t } from '@/academy-os/i18n/messages'
import { isStaffActionFail } from '@/academy-os/lib/staff-action-result'
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'
import type { PrivateLessonRequestStatus } from '@/lib/private-lesson-constants'

type Props = {
  requestId: number
  locale: OsLocale
  status: PrivateLessonRequestStatus
  internalNotes?: string | null
  agreementDetails?: string | null
  currencyDefault?: string
  approvedPriceMinor?: number | null
}

export function PrivateLessonRequestOpsForm({
  requestId,
  locale,
  status,
  internalNotes,
  agreementDetails,
  currencyDefault = 'ILS',
  approvedPriceMinor,
}: Props) {
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [notes, setNotes] = useState(internalNotes ?? '')
  const [agreement, setAgreement] = useState(agreementDetails ?? '')
  const [priceMinor, setPriceMinor] = useState('')
  const [currency, setCurrency] = useState(currencyDefault)
  const [rejectReason, setRejectReason] = useState('')

  function run(action: () => Promise<unknown>) {
    setError(null)
    start(() => {
      action()
        .then((result) => {
          if (isStaffActionFail(result)) setError(result.error)
        })
        .catch((e: Error) => setError(e.message))
    })
  }

  return (
    <div className="os-stack">
      {error ? (
        <p className="os-banner os-banner--error" role="alert">
          {error}
        </p>
      ) : null}

      <form
        className="os-stack"
        onSubmit={(e) => {
          e.preventDefault()
          run(() => plrSaveInternalNotes(requestId, notes))
        }}
      >
        <label className="os-field">
          <span className="os-field__label">{t(locale, 'plrInternalNotes')}</span>
          <textarea className="os-textarea" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        <button type="submit" className="os-btn os-btn--secondary" disabled={pending}>
          {t(locale, 'save')}
        </button>
      </form>

      {status === 'new' ? (
        <button
          type="button"
          className="os-btn"
          disabled={pending}
          onClick={() => run(() => plrStartReview(requestId))}
        >
          {t(locale, 'plrStartReview')}
        </button>
      ) : null}

      {status === 'under_review' ? (
        <button
          type="button"
          className="os-btn"
          disabled={pending}
          onClick={() => run(() => plrMarkContacted(requestId))}
        >
          {t(locale, 'plrMarkContacted')}
        </button>
      ) : null}

      {status === 'contacted' ? (
        <form
          className="os-stack"
          onSubmit={(e) => {
            e.preventDefault()
            const minor = Number(priceMinor)
            run(() =>
              plrApprove(requestId, {
                finalPriceMinor: minor,
                currency: currency as 'ILS' | 'USD' | 'EUR',
                agreementDetails: agreement,
              }),
            )
          }}
        >
          <label className="os-field">
            <span className="os-field__label">{t(locale, 'plrFinalPrice')}</span>
            <input
              className="os-input"
              type="number"
              min={1}
              step={1}
              required
              value={priceMinor}
              onChange={(e) => setPriceMinor(e.target.value)}
            />
          </label>
          <label className="os-field">
            <span className="os-field__label">{t(locale, 'fieldCurrency')}</span>
            <select className="os-select" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {DISPLAY_CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="os-field">
            <span className="os-field__label">{t(locale, 'plrAgreementDetails')}</span>
            <textarea className="os-textarea" rows={3} value={agreement} onChange={(e) => setAgreement(e.target.value)} />
          </label>
          <button type="submit" className="os-btn" disabled={pending}>
            {t(locale, 'plrApprove')}
          </button>
        </form>
      ) : null}

      {status === 'approved' ? (
        <form
          className="os-stack"
          onSubmit={(e) => {
            e.preventDefault()
            const minor = priceMinor.trim() ? Number(priceMinor) : undefined
            run(() =>
              plrAmendApproval(requestId, {
                finalPriceMinor: minor,
                currency: minor != null ? (currency as 'ILS' | 'USD' | 'EUR') : undefined,
                agreementDetails: agreement,
              }),
            )
          }}
        >
          <p className="os-table__sub">
            {approvedPriceMinor != null
              ? `${t(locale, 'plrFinalPrice')}: ${approvedPriceMinor} ${currencyDefault}`
              : null}
          </p>
          <label className="os-field">
            <span className="os-field__label">{t(locale, 'plrFinalPrice')}</span>
            <input
              className="os-input"
              type="number"
              min={1}
              step={1}
              placeholder={approvedPriceMinor != null ? String(approvedPriceMinor) : undefined}
              value={priceMinor}
              onChange={(e) => setPriceMinor(e.target.value)}
            />
          </label>
          <label className="os-field">
            <span className="os-field__label">{t(locale, 'fieldCurrency')}</span>
            <select className="os-select" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {DISPLAY_CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="os-field">
            <span className="os-field__label">{t(locale, 'plrAgreementDetails')}</span>
            <textarea className="os-textarea" rows={3} value={agreement} onChange={(e) => setAgreement(e.target.value)} />
          </label>
          <button type="submit" className="os-btn os-btn--secondary" disabled={pending}>
            {t(locale, 'save')}
          </button>
        </form>
      ) : null}

      {['new', 'under_review', 'contacted'].includes(status) ? (
        <form
          className="os-stack"
          onSubmit={(e) => {
            e.preventDefault()
            run(() => plrReject(requestId, { customerRejectionReason: rejectReason }))
          }}
        >
          <label className="os-field">
            <span className="os-field__label">{t(locale, 'plrRejectionReason')}</span>
            <textarea className="os-textarea" rows={2} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
          </label>
          <button type="submit" className="os-btn os-btn--danger" disabled={pending}>
            {t(locale, 'plrReject')}
          </button>
        </form>
      ) : null}
    </div>
  )
}