'use client'

import type { ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { regDelete } from '@/academy-os/actions/registration-requests'
import { plrDelete } from '@/academy-os/actions/private-lessons'
import { FeedbackRegion } from '@/academy-os/components/FeedbackBanner'
import { Button } from '@/academy-os/components/ui/Button'
import { ConfirmDialog } from '@/academy-os/components/ui/ConfirmDialog'
import { ViewDetailsLink } from '@/academy-os/components/ui/ViewDetailsLink'
import { hasWhatsAppPhone, WhatsAppContact } from '@/academy-os/components/ui/WhatsAppContact'
import { t, type OsLocale } from '@/academy-os/i18n/messages'
import { isStaffActionFail } from '@/academy-os/lib/staff-action-result'

type Kind = 'registration' | 'private_lesson'

type Props = {
  locale: OsLocale
  detailsHref: string
  requestId: number
  kind: Kind
  canDelete: boolean
  whatsappE164?: string | null
  children?: ReactNode
}

export function PendingRequestRowActions({
  locale,
  detailsHref,
  requestId,
  kind,
  canDelete,
  whatsappE164,
  children,
}: Props) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [open, setOpen] = useState(false)
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)

  const onConfirmDelete = () => {
    start(async () => {
      const result = kind === 'registration' ? await regDelete(requestId) : await plrDelete(requestId)
      if (isStaffActionFail(result)) {
        setOpen(false)
        setFeedback({ tone: 'error', text: result.error })
        return
      }
      setOpen(false)
      setFeedback({ tone: 'ok', text: t(locale, 'requestDeletedOk') })
      router.refresh()
    })
  }

  return (
    <>
      <div className="os-table-row-actions">
        {hasWhatsAppPhone(whatsappE164) ? (
          <WhatsAppContact locale={locale} e164={whatsappE164} layout="button" />
        ) : null}
        <ViewDetailsLink href={detailsHref} locale={locale} />
        {children}
        {canDelete ? (
          <Button variant="danger" size="sm" type="button" onClick={() => setOpen(true)}>
            {t(locale, 'deleteRequest')}
          </Button>
        ) : null}
      </div>
      <FeedbackRegion
        feedback={feedback}
        onDismiss={() => setFeedback(null)}
        dismissLabel={t(locale, 'dismiss')}
      />
      <ConfirmDialog
        open={open}
        tone="danger"
        title={t(locale, 'confirmDeleteRequestTitle')}
        text={t(locale, 'confirmDeleteRequestText')}
        confirmLabel={t(locale, 'deleteRequest')}
        cancelLabel={t(locale, 'cancel')}
        pending={pending}
        onConfirm={onConfirmDelete}
        onCancel={() => setOpen(false)}
      />
    </>
  )
}