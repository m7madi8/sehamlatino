'use client'

import { useState, useTransition } from 'react'

import {
  confirmManualGiftFulfillment,
  revokeGiftVoucher,
  updateVoucherCoordination,
} from '@/academy-os/actions/gifts'
import type { GiftCoordinationStatus } from '@/lib/gift-constants'

type Props = {
  voucherId: number
  isManual: boolean
  revocable: boolean
  locale: 'ar' | 'en'
  initial: {
    coordinationStatus: GiftCoordinationStatus
    schedulingNotes: string
    serviceScheduledAt: string
  }
}

export function GiftVoucherOpsForm({ voucherId, isManual, revocable, locale, initial }: Props) {
  const [pending, start] = useTransition()
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [coordinationStatus, setCoordinationStatus] = useState(initial.coordinationStatus)
  const [notes, setNotes] = useState(initial.schedulingNotes)
  const [scheduledAt, setScheduledAt] = useState(initial.serviceScheduledAt)
  const [revokeReason, setRevokeReason] = useState('')

  const t = (en: string, ar: string) => (locale === 'ar' ? ar : en)

  function onCoordinationSave() {
    setMessage(null)
    setError(null)
    start(async () => {
      try {
        await updateVoucherCoordination(voucherId, {
          coordinationStatus,
          schedulingNotes: notes,
          serviceScheduledAt: scheduledAt || null,
        })
        setMessage(t('Coordination saved.', 'تم حفظ التنسيق.'))
      } catch (err) {
        setError(err instanceof Error ? err.message : t('Save failed.', 'فشل الحفظ.'))
      }
    })
  }

  function onFulfill() {
    if (!window.confirm(t('Confirm manual fulfillment?', 'تأكيد إتمام الخدمة؟'))) return
    setMessage(null)
    setError(null)
    start(async () => {
      try {
        await confirmManualGiftFulfillment(voucherId, notes)
        setMessage(t('Marked as fulfilled.', 'تم تسجيل الإتمام.'))
      } catch (err) {
        setError(err instanceof Error ? err.message : t('Action failed.', 'فشل الإجراء.'))
      }
    })
  }

  function onRevoke() {
    if (!window.confirm(t('Revoke this voucher?', 'إلغاء هذه القسيمة؟'))) return
    setMessage(null)
    setError(null)
    start(async () => {
      try {
        await revokeGiftVoucher(voucherId, revokeReason)
        setMessage(t('Voucher revoked.', 'تم إلغاء القسيمة.'))
      } catch (err) {
        setError(err instanceof Error ? err.message : t('Revocation failed.', 'فشل الإلغاء.'))
      }
    })
  }

  return (
    <div className="aos-stack">
      {isManual ? (
        <section className="aos-card">
          <h2 className="aos-h1" style={{ fontSize: '1rem' }}>
            {t('Manual coordination', 'تنسيق الخدمة')}
          </h2>
          <label className="aos-field">
            <span>{t('Status', 'الحالة')}</span>
            <select
              className="aos-input"
              value={coordinationStatus}
              onChange={(e) => setCoordinationStatus(e.target.value as GiftCoordinationStatus)}
            >
              <option value="pending">{t('Pending', 'بانتظار')}</option>
              <option value="coordinating">{t('Coordinating', 'جاري التنسيق')}</option>
              <option value="scheduled">{t('Scheduled', 'مجدولة')}</option>
            </select>
          </label>
          <label className="aos-field">
            <span>{t('Scheduled at', 'موعد الخدمة')}</span>
            <input
              className="aos-input"
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
            />
          </label>
          <label className="aos-field">
            <span>{t('Notes', 'ملاحظات')}</span>
            <textarea className="aos-input" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <div className="aos-actions">
            <button type="button" className="aos-btn aos-btn--sm" disabled={pending} onClick={onCoordinationSave}>
              {t('Save coordination', 'حفظ التنسيق')}
            </button>
            <button type="button" className="aos-btn aos-btn--sm aos-btn--ghost" disabled={pending} onClick={onFulfill}>
              {t('Confirm fulfillment', 'تأكيد الإتمام')}
            </button>
          </div>
        </section>
      ) : null}

      {revocable ? (
        <section className="aos-card">
          <h2 className="aos-h1" style={{ fontSize: '1rem' }}>
            {t('Revocation', 'إلغاء')}
          </h2>
          <label className="aos-field">
            <span>{t('Reason', 'السبب')}</span>
            <input
              className="aos-input"
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder={t('Required', 'مطلوب')}
            />
          </label>
          <button type="button" className="aos-btn aos-btn--sm aos-btn--danger" disabled={pending} onClick={onRevoke}>
            {t('Revoke voucher', 'إلغاء القسيمة')}
          </button>
        </section>
      ) : null}

      {message ? <p className="aos-hint">{message}</p> : null}
      {error ? <p className="aos-hint aos-hint--error">{error}</p> : null}
    </div>
  )
}