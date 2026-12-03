'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, useTransition } from 'react'

import { grantManualEnrollment, revokeEnrollment } from '@/academy-os/actions/enrollments'
import { FeedbackRegion } from '@/academy-os/components/FeedbackBanner'
import { Button } from '@/academy-os/components/ui/Button'
import { ConfirmDialog } from '@/academy-os/components/ui/ConfirmDialog'
import { Field } from '@/academy-os/components/ui/Field'
import { t, type OsLocale } from '@/academy-os/i18n/messages'

type Option = { id: number; label: string }
type Feedback = { tone: 'ok' | 'error'; text: string } | null

export function EnrollmentGrantForm({
  locale,
  students,
  courses,
  defaultStudentId,
}: {
  locale: OsLocale
  students: Option[]
  courses: Option[]
  defaultStudentId?: number
}) {
  const router = useRouter()
  const formRef = useRef<HTMLFormElement>(null)
  const [pending, start] = useTransition()
  const [selection, setSelection] = useState<{ student: Option; course: Option } | null>(null)
  const [feedback, setFeedback] = useState<Feedback>(null)

  const onConfirm = () => {
    if (!selection) return
    start(async () => {
      try {
        await grantManualEnrollment(selection.student.id, selection.course.id)
        setSelection(null)
        formRef.current?.reset()
        setFeedback({ tone: 'ok', text: t(locale, 'accessGranted') })
        router.refresh()
      } catch (err) {
        setSelection(null)
        setFeedback({ tone: 'error', text: err instanceof Error ? err.message : t(locale, 'actionFailed') })
      }
    })
  }

  return (
    <form
      ref={formRef}
      className="os-stack os-stack--sm"
      onSubmit={(e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        const student = students.find((s) => s.id === Number(fd.get('studentId')))
        const course = courses.find((c) => c.id === Number(fd.get('courseId')))
        if (!student || !course) return
        setFeedback(null)
        setSelection({ student, course })
      }}
    >
      <FeedbackRegion feedback={feedback} onDismiss={() => setFeedback(null)} dismissLabel={t(locale, 'dismiss')} />
      <div className="os-inline-form">
        <Field id="grant-student" label={t(locale, 'fieldStudent')}>
          <select name="studentId" required className="os-select" defaultValue={defaultStudentId ?? ''}>
            <option value="">{t(locale, 'selectPlaceholder')}</option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </Field>
        <Field id="grant-course" label={t(locale, 'fieldCourse')}>
          <select name="courseId" required className="os-select" defaultValue="">
            <option value="">{t(locale, 'selectPlaceholder')}</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        <Button type="submit">{t(locale, 'grantAccess')}</Button>
      </div>
      <ConfirmDialog
        open={selection != null}
        title={t(locale, 'confirmGrantTitle')}
        text={
          selection ? (
            <>
              <p>{t(locale, 'confirmGrantText')}</p>
              <dl className="os-kv">
                <dt>{t(locale, 'fieldStudent')}</dt>
                <dd>{selection.student.label}</dd>
                <dt>{t(locale, 'fieldCourse')}</dt>
                <dd>{selection.course.label}</dd>
              </dl>
            </>
          ) : null
        }
        confirmLabel={t(locale, 'grantAccess')}
        cancelLabel={t(locale, 'cancel')}
        pending={pending}
        onConfirm={onConfirm}
        onCancel={() => setSelection(null)}
      />
    </form>
  )
}

export function EnrollmentRevokeButton({
  enrollmentId,
  locale,
  subject,
}: {
  enrollmentId: number
  locale: OsLocale
  /** Student and course shown in the confirmation, for example "Sara — Bachata". */
  subject?: string
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <>
      <Button variant="danger" size="sm" onClick={() => (setError(null), setOpen(true))}>
        {t(locale, 'revokeAccess')}
      </Button>
      <ConfirmDialog
        open={open}
        tone="danger"
        title={t(locale, 'confirmRevokeTitle')}
        text={
          <>
            <p>{t(locale, 'confirmRevokeText')}</p>
            {subject ? <p className="os-dialog__subject">{subject}</p> : null}
            {error ? (
              <p className="os-field__error" role="alert">
                {error}
              </p>
            ) : null}
          </>
        }
        confirmLabel={t(locale, 'revokeAccess')}
        cancelLabel={t(locale, 'cancel')}
        pending={pending}
        onConfirm={() =>
          start(async () => {
            try {
              await revokeEnrollment(enrollmentId, 'administrative')
              setOpen(false)
              router.refresh()
            } catch (err) {
              setError(err instanceof Error ? err.message : t(locale, 'actionFailed'))
            }
          })
        }
        onCancel={() => setOpen(false)}
      />
    </>
  )
}
