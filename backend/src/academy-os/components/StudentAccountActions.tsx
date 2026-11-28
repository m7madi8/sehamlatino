'use client'

import { useTransition } from 'react'

import { setStudentAccountStatus } from '@/academy-os/actions/students'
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
  const [pending, start] = useTransition()

  return (
    <div className="aos-actions">
      {accountStatus === 'active' ? (
        <button
          type="button"
          className="aos-btn aos-btn--ghost"
          disabled={pending}
          onClick={() => start(() => void setStudentAccountStatus(studentId, 'suspended'))}
        >
          {t(locale, 'suspendAccount')}
        </button>
      ) : (
        <button
          type="button"
          className="aos-btn"
          disabled={pending}
          onClick={() => start(() => void setStudentAccountStatus(studentId, 'active'))}
        >
          {t(locale, 'reactivateAccount')}
        </button>
      )}
    </div>
  )
}