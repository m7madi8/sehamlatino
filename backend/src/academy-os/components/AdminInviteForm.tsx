'use client'

import { useState, useTransition } from 'react'

import { createAdministrator } from '@/academy-os/actions/admins'
import { FeedbackBanner } from '@/academy-os/components/FeedbackBanner'
import { t, type OsLocale } from '@/academy-os/i18n/messages'

export function AdminInviteForm({ locale }: { locale: OsLocale }) {
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [pending, start] = useTransition()

  return (
    <form
      className="aos-card"
      onSubmit={(e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        start(async () => {
          try {
            await createAdministrator({
              email: String(fd.get('email')),
              password: String(fd.get('password')),
              displayName: String(fd.get('displayName') || '') || undefined,
              role: 'admin',
            })
            setMessage({ tone: 'ok', text: locale === 'ar' ? 'تم إنشاء الحساب.' : 'Administrator created.' })
            e.currentTarget.reset()
          } catch (err) {
            setMessage({ tone: 'error', text: err instanceof Error ? err.message : t(locale, 'error') })
          }
        })
      }}
    >
      <h2 className="aos-h1" style={{ fontSize: '1.05rem' }}>
        {locale === 'ar' ? 'إضافة مسؤول' : 'Invite administrator'}
      </h2>
      {message ? <FeedbackBanner tone={message.tone} message={message.text} /> : null}
      <label className="aos-field">
        <span>{t(locale, 'email')}</span>
        <input name="email" type="email" required />
      </label>
      <label className="aos-field">
        <span>{locale === 'ar' ? 'الاسم المعروض' : 'Display name'}</span>
        <input name="displayName" type="text" />
      </label>
      <label className="aos-field">
        <span>{t(locale, 'password')}</span>
        <input name="password" type="password" minLength={10} required autoComplete="new-password" />
      </label>
      <button type="submit" className="aos-btn aos-btn--sm" disabled={pending}>
        {t(locale, 'confirm')}
      </button>
    </form>
  )
}