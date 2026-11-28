'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'

import { extendEnrollment } from '@/academy-os/actions/enrollments'
import { t, type OsLocale } from '@/academy-os/i18n/messages'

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
  const [pending, start] = useTransition()

  const defaultDate = currentExpires ? new Date(currentExpires).toISOString().slice(0, 16) : ''

  return (
    <form
      className="aos-actions"
      onSubmit={(e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        const raw = String(fd.get('expiresAt'))
        const iso = new Date(raw).toISOString()
        start(async () => {
          await extendEnrollment(enrollmentId, iso)
          router.refresh()
        })
      }}
    >
      <input
        name="expiresAt"
        type="datetime-local"
        defaultValue={defaultDate}
        required
        style={{ fontSize: '0.85rem', padding: '0.35rem' }}
      />
      <button type="submit" className="aos-btn aos-btn--sm" disabled={pending}>
        {locale === 'ar' ? 'تمديد' : 'Extend'}
      </button>
    </form>
  )
}