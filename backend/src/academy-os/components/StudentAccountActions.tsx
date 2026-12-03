'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { setStudentAccountStatus } from '@/academy-os/actions/students'
import { FeedbackRegion } from '@/academy-os/components/FeedbackBanner'
import { Button } from '@/academy-os/components/ui/Button'
import { ConfirmDialog } from '@/academy-os/components/ui/ConfirmDialog'
import { t, type OsLocale } from '@/academy-os/i18n/messages'

export function StudentAccountActions({
  studentId,
  accountStatus,
  locale,
}: {
  studentId: number
  accountStatus: 'active' | 'suspended'
  locale: OsLocale
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [open, setOpen] = useState(false)
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const suspending = accountStatus === 'active'

  const onConfirm = () => {
    start(async () => {
      try {
        await setStudentAccountStatus(studentId, suspending ? 'suspended' : 'active')
        setOpen(false)
        setFeedback({ tone: 'ok', text: t(locale, suspending ? 'accountSuspended' : 'accountReactivated') })
        router.refresh()
      } catch (err) {
        setOpen(false)
        setFeedback({ tone: 'error', text: err instanceof Error ? err.message : t(locale, 'actionFailed') })
      }
    })
  }

  return (
    <div className="os-stack os-stack--sm">
      <FeedbackRegion feedback={feedback} onDismiss={() => setFeedback(null)} dismissLabel={t(locale, 'dismiss')} />
      <div className="os-cluster">
        <Button variant={suspending ? 'danger' : 'primary'} size="sm" onClick={() => setOpen(true)}>
          {t(locale, suspending ? 'suspendAccount' : 'reactivateAccount')}
        </Button>
      </div>
      <ConfirmDialog
        open={open}
        tone={suspending ? 'danger' : 'default'}
        title={t(locale, suspending ? 'confirmSuspendTitle' : 'confirmReactivateTitle')}
        text={t(locale, suspending ? 'confirmSuspendText' : 'confirmReactivateText')}
        confirmLabel={t(locale, suspending ? 'suspendAccount' : 'reactivateAccount')}
        cancelLabel={t(locale, 'cancel')}
        pending={pending}
        onConfirm={onConfirm}
        onCancel={() => setOpen(false)}
      />
    </div>
  )
}
