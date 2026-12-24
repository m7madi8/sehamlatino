'use client'

import { useState, useTransition } from 'react'

import {
  regApprove,
  regReject,
  regReissuePaymentLink,
  regResendPaymentWhatsApp,
  regSaveInternalNotes,
  regTransitionStatus,
} from '@/academy-os/actions/registration-requests'
import type { OsLocale } from '@/academy-os/i18n/messages'
import { t } from '@/academy-os/i18n/messages'
import { isStaffActionFail } from '@/academy-os/lib/staff-action-result'
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'
import type { RegistrationRequestStatus } from '@/lib/registration-constants'

type Props = {
  requestId: number
  locale: OsLocale
  status: RegistrationRequestStatus
  internalNotes?: string | null
  pricingMode?: string | null
  approvedPriceMinor?: number | null
  whatsappStatus?: string | null
  whatsappPaidStatus?: string | null
  whatsappLastError?: string | null
  whatsappAttempts?: number | null
}

export function RegistrationRequestOpsForm({
  requestId,
  locale,
  status,
  internalNotes,
  pricingMode = 'quote_required',
  approvedPriceMinor,
  whatsappStatus,
  whatsappPaidStatus,
  whatsappLastError,
  whatsappAttempts,
}: Props) {
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [notes, setNotes] = useState(internalNotes ?? '')
  const [priceMinor, setPriceMinor] = useState('')
  const [currency, setCurrency] = useState('ILS')
  const [agreement, setAgreement] = useState('')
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

  const resumeAccepted = status === 'accepted'
  const needsPrice = pricingMode === 'quote_required' && !resumeAccepted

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
          run(() => regSaveInternalNotes(requestId, notes))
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
          onClick={() => run(() => regTransitionStatus(requestId, 'under_review'))}
        >
          {t(locale, 'plrStartReview')}
        </button>
      ) : null}

      {status === 'under_review' || status === 'new' || resumeAccepted ? (
        <form
          className="os-stack"
          onSubmit={(e) => {
            e.preventDefault()
            const minor = needsPrice
              ? Number(priceMinor)
              : resumeAccepted && typeof approvedPriceMinor === 'number'
                ? approvedPriceMinor
                : undefined
            if (needsPrice && (minor === undefined || !Number.isFinite(minor) || minor <= 0)) {
              setError(t(locale, 'regPriceRequired'))
              return
            }
            run(() =>
              regApprove(
                requestId,
                {
                  finalPriceMinor: minor,
                  currency: currency as (typeof DISPLAY_CURRENCIES)[number],
                  agreementDetails: agreement || undefined,
                },
                locale,
              ),
            )
          }}
        >
          {needsPrice ? (
            <label className="os-field">
              <span className="os-field__label">{t(locale, 'plrFinalPrice')}</span>
              <input
                className="os-input"
                inputMode="numeric"
                value={priceMinor}
                onChange={(e) => setPriceMinor(e.target.value)}
              />
            </label>
          ) : null}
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
            {t(locale, 'regApproveAndPay')}
          </button>
        </form>
      ) : null}

      {status === 'payment_pending' ? (
        <div className="os-stack">
          <p className="os-muted">
            {t(locale, 'regWhatsAppStatus')}: {whatsappStatus ?? '—'}
            {typeof whatsappAttempts === 'number' ? ` (${whatsappAttempts})` : ''}
            {whatsappPaidStatus ? ` · ${t(locale, 'regWhatsAppPaidStatus')}: ${whatsappPaidStatus}` : ''}
          </p>
          {whatsappLastError ? (
            <p className="os-banner os-banner--warning" role="status">
              {whatsappLastError}
            </p>
          ) : null}
          <button
            type="button"
            className="os-btn os-btn--secondary"
            disabled={pending}
            onClick={() => run(() => regResendPaymentWhatsApp(requestId))}
          >
            {t(locale, 'regResendWhatsApp')}
          </button>
          <button
            type="button"
            className="os-btn"
            disabled={pending}
            onClick={() => run(() => regReissuePaymentLink(requestId, locale))}
          >
            {t(locale, 'regReissueHypLink')}
          </button>
        </div>
      ) : null}

      {status !== 'rejected' && status !== 'paid' && status !== 'completed' && status !== 'payment_pending' ? (
        <form
          className="os-stack"
          onSubmit={(e) => {
            e.preventDefault()
            run(() => regReject(requestId, { customerRejectionReason: rejectReason || undefined }))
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