'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { grantManualEnrollment, revokeEnrollment } from '@/academy-os/actions/enrollments'
import { t, type OsLocale } from '@/academy-os/i18n/messages'

export function EnrollmentGrantForm({
  locale,
  students,
  courses,
}: {
  locale: OsLocale
  students: { id: number; label: string }[]
  courses: { id: number; label: string }[]
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)

  return (
    <form
      className="aos-card"
      onSubmit={(e) => {
        e.preventDefault()
        setError(null)
        const fd = new FormData(e.currentTarget)
        const studentId = Number(fd.get('studentId'))
        const courseId = Number(fd.get('courseId'))
        start(async () => {
          try {
            await grantManualEnrollment(studentId, courseId)
            router.refresh()
            e.currentTarget.reset()
          } catch (err) {
            setError(err instanceof Error ? err.message : t(locale, 'error'))
          }
        })
      }}
    >
      <h2 className="aos-h1" style={{ fontSize: '1.05rem' }}>
        {t(locale, 'grantAccess')}
      </h2>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
        <label className="aos-field" style={{ flex: 1, marginBottom: 0 }}>
          <span>{t(locale, 'navStudents')}</span>
          <select name="studentId" required>
            <option value="">{locale === 'ar' ? 'اختيار' : 'Select'}</option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className="aos-field" style={{ flex: 1, marginBottom: 0 }}>
          <span>{t(locale, 'navCourses')}</span>
          <select name="courseId" required>
            <option value="">{locale === 'ar' ? 'اختيار' : 'Select'}</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="aos-btn aos-btn--sm" disabled={pending}>
          {t(locale, 'confirm')}
        </button>
      </div>
      {error ? <p className="aos-status">{error}</p> : null}
    </form>
  )
}

export function EnrollmentRevokeButton({
  enrollmentId,
  locale,
}: {
  enrollmentId: number
  locale: OsLocale
}) {
  const router = useRouter()
  const [pending, start] = useTransition()

  return (
    <button
      type="button"
      className="aos-btn aos-btn--ghost aos-btn--sm"
      disabled={pending}
      onClick={() => {
        if (!confirm(t(locale, 'confirm'))) return
        start(async () => {
          await revokeEnrollment(enrollmentId, 'administrative')
          router.refresh()
        })
      }}
    >
      {t(locale, 'revokeAccess')}
    </button>
  )
}