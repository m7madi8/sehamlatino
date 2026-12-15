'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import {
  confirmManualGiftFulfillment,
  revokeGiftVoucher,
  updateVoucherCoordination,
} from '@/academy-os/actions/gifts'
import { FeedbackRegion } from '@/academy-os/components/FeedbackBanner'
import { Button } from '@/academy-os/components/ui/Button'
import { ConfirmDialog } from '@/academy-os/components/ui/ConfirmDialog'
import { Field } from '@/academy-os/components/ui/Field'
import { SectionPanel } from '@/academy-os/components/ui/SectionPanel'
import { t, type OsLocale } from '@/academy-os/i18n/messages'
import { statusOptions } from '@/academy-os/lib/status-labels'
import type { GiftCoordinationStatus } from '@/lib/gift-constants'

type Props = {
  voucherId: number
  isManual: boolean
  revocable: boolean
  locale: OsLocale
  initial: {
    coordinationStatus: GiftCoordinationStatus
    schedulingNotes: string
    serviceScheduledAt: string | null
  }
}

type Feedback = { tone: 'ok' | 'error'; text: string } | null

function toLocalInput(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function GiftVoucherOpsForm({ voucherId, isManual, revocable, locale, initial }: Props) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [feedback, setFeedback] = useState<Feedback>(null)
  const [coordinationStatus, setCoordinationStatus] = useState(initial.coordinationStatus)
  const [notes, setNotes] = useState(initial.schedulingNotes)
  const [scheduledAt, setScheduledAt] = useState(() => toLocalInput(initial.serviceScheduledAt))
  const [revokeReason, setRevokeReason] = useState('')
  const [reasonError, setReasonError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<'fulfill' | 'revoke' | null>(null)

  const run = (action: () => Promise<unknown>, okKey: Parameters<typeof t>[1]) => {
    setFeedback(null)
    start(async () => {
      try {
        await action()
        setDialog(null)
        setFeedback({ tone: 'ok', text: t(locale, okKey) })
        router.refresh()
      } catch (err) {
        setDialog(null)
        setFeedback({ tone: 'error', text: err instanceof Error ? err.message : t(locale, 'actionFailed') })
      }
    })
  }

  const onCoordinationSave = () => {
    const scheduledIso = scheduledAt ? new Date(scheduledAt).toISOString() : null
    run(
      () =>
        updateVoucherCoordination(voucherId, {
          coordinationStatus,
          schedulingNotes: notes,
          serviceScheduledAt: scheduledIso,
        }),
      'coordinationSaved',
    )
  }

  return (
    <div className="os-stack">
      <FeedbackRegion feedback={feedback} onDismiss={() => setFeedback(null)} dismissLabel={t(locale, 'dismiss')} />

      {isManual ? (
        <SectionPanel
          title={t(locale, 'coordinationTitle')}
          description={t(locale, 'coordinationLead')}
          priority
          footer={
            <div className="os-cluster os-cluster--end">
              <Button variant="secondary" onClick={() => setDialog('fulfill')} disabled={pending}>
                {t(locale, 'confirmFulfillment')}
              </Button>
              <Button onClick={onCoordinationSave} loading={pending && dialog === null}>
                {t(locale, 'saveCoordination')}
              </Button>
            </div>
          }
        >
          <div className="os-form-grid">
            <Field id="voucher-coordination" label={t(locale, 'fieldCoordinationStatus')}>
              <select
                className="os-select"
                value={coordinationStatus}
                onChange={(e) => setCoordinationStatus(e.target.value as GiftCoordinationStatus)}
              >
                {statusOptions('coordinationStatus', locale).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="voucher-scheduled" label={t(locale, 'fieldScheduledAt')} optionalLabel={t(locale, 'optional')}>
              <input
                className="os-input"
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
              />
            </Field>
            <Field id="voucher-notes" label={t(locale, 'fieldNotes')} optionalLabel={t(locale, 'optional')} className="is-full">
              <textarea className="os-textarea" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
          </div>
        </SectionPanel>
      ) : null}

      {revocable ? (
        <SectionPanel title={t(locale, 'revocationTitle')} description={t(locale, 'revocationLead')}>
          <div className="os-inline-form">
            <Field id="voucher-revoke-reason" label={t(locale, 'fieldReason')} error={reasonError}>
              <input
                className="os-input"
                value={revokeReason}
                onChange={(e) => {
                  setRevokeReason(e.target.value)
                  if (e.target.value.trim()) setReasonError(null)
                }}
                required
              />
            </Field>
            <Button
              variant="danger"
              disabled={pending}
              onClick={() => {
                if (!revokeReason.trim()) {
                  setReasonError(t(locale, 'reasonRequired'))
                  return
                }
                setDialog('revoke')
              }}
            >
              {t(locale, 'revokeVoucher')}
            </Button>
          </div>
        </SectionPanel>
      ) : null}

      <ConfirmDialog
        open={dialog === 'fulfill'}
        title={t(locale, 'confirmFulfillmentTitle')}
        text={t(locale, 'confirmFulfillmentText')}
        confirmLabel={t(locale, 'confirmFulfillment')}
        cancelLabel={t(locale, 'cancel')}
        pending={pending}
        onConfirm={() => run(() => confirmManualGiftFulfillment(voucherId, notes), 'fulfillmentRecorded')}
        onCancel={() => setDialog(null)}
      />
      <ConfirmDialog
        open={dialog === 'revoke'}
        tone="danger"
        title={t(locale, 'confirmRevokeVoucherTitle')}
        text={
          <>
            <p>{t(locale, 'confirmRevokeVoucherText')}</p>
            <p className="os-dialog__subject">{revokeReason}</p>
          </>
        }
        confirmLabel={t(locale, 'revokeVoucher')}
        cancelLabel={t(locale, 'cancel')}
        pending={pending}
        onConfirm={() => run(() => revokeGiftVoucher(voucherId, revokeReason.trim()), 'voucherRevoked')}
        onCancel={() => setDialog(null)}
      />
    </div>
  )
}
