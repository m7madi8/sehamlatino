'use client'

import { useRouter } from 'next/navigation'
import { useId, useState, useTransition } from 'react'

import { extendEnrollment } from '@/academy-os/actions/enrollments'
import { Button } from '@/academy-os/components/ui/Button'
import { ConfirmDialog } from '@/academy-os/components/ui/ConfirmDialog'
import { Field } from '@/academy-os/components/ui/Field'
import { t, type OsLocale } from '@/academy-os/i18n/messages'

function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function EnrollmentExtendForm({
  enrollmentId,
  locale,
  currentExpires,
}: {
  enrollmentId: number
  locale: OsLocale
  currentExpires?: string | null
}) {
  const router = useRouter()
  const inputId = useId()
  const [pending, start] = useTransition()
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState(() => toLocalInput(currentExpires))
  const [error, setError] = useState<string | null>(null)
  const parsed = value ? new Date(value) : null
  const valid = parsed != null && !Number.isNaN(parsed.getTime())

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => {
          setError(null)
          setValue(toLocalInput(currentExpires))
          setOpen(true)
        }}
      >
        {t(locale, 'extendAccess')}
      </Button>
      <ConfirmDialog
        open={open}
        title={t(locale, 'confirmExtendTitle')}
        text={t(locale, 'confirmExtendText')}
        confirmLabel={t(locale, 'save')}
        cancelLabel={t(locale, 'cancel')}
        pending={pending}
        confirmDisabled={!valid}
        onConfirm={() => {
          if (!valid || !parsed) return
          start(async () => {
            try {
              await extendEnrollment(enrollmentId, parsed.toISOString())
              setOpen(false)
              router.refresh()
            } catch (err) {
              setError(err instanceof Error ? err.message : t(locale, 'actionFailed'))
            }
          })
        }}
        onCancel={() => setOpen(false)}
      >
        <Field id={inputId} label={t(locale, 'extendUntil')} error={error}>
          <input
            type="datetime-local"
            className="os-input"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            required
          />
        </Field>
      </ConfirmDialog>
    </>
  )
}
