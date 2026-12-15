'use client'

import { useTransition } from 'react'

import { refundApprove, refundMarkSubmitted, refundReject } from '@/academy-os/actions/refunds'
import { t, type OsLocale } from '@/academy-os/i18n/messages'

type Props = {
  locale: OsLocale
  refundId: number
  status: string
}

export function RefundReviewForm({ locale, refundId, status }: Props) {
  const [pending, start] = useTransition()

  if (status !== 'requested' && status !== 'approved') return null

  return (
    <div className="os-button-row">
      {status === 'requested' ? (
        <>
          <button
            type="button"
            className="os-btn os-btn--primary"
            disabled={pending}
            onClick={() => start(() => void refundApprove(refundId))}
          >
            {t(locale, 'refundApprove')}
          </button>
          <button
            type="button"
            className="os-btn os-btn--ghost"
            disabled={pending}
            onClick={() => start(() => void refundReject(refundId))}
          >
            {t(locale, 'refundReject')}
          </button>
        </>
      ) : (
        <button
          type="button"
          className="os-btn os-btn--secondary"
          disabled={pending}
          onClick={() => start(() => void refundMarkSubmitted(refundId))}
        >
          {t(locale, 'refundMarkSubmitted')}
        </button>
      )}
    </div>
  )
}