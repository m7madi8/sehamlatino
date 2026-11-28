'use client'

import { useState, useTransition } from 'react'

import { saveAcademySettings, type AcademySettingsInput } from '@/academy-os/actions/settings'
import { FeedbackBanner } from '@/academy-os/components/FeedbackBanner'
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'
import { t, type OsLocale } from '@/academy-os/i18n/messages'

export function AcademySettingsEditor({ locale, initial }: { locale: OsLocale; initial: AcademySettingsInput }) {
  const [form, setForm] = useState(initial)
  const [dirty, setDirty] = useState(false)
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [pending, start] = useTransition()

  return (
    <form
      className="aos-card"
      onSubmit={(e) => {
        e.preventDefault()
        setMessage(null)
        start(async () => {
          try {
            await saveAcademySettings(form)
            setDirty(false)
            setMessage({ tone: 'ok', text: locale === 'ar' ? 'تم حفظ الإعدادات.' : 'Settings saved.' })
          } catch (err) {
            setMessage({ tone: 'error', text: err instanceof Error ? err.message : t(locale, 'error') })
          }
        })
      }}
    >
      {dirty ? (
        <p style={{ fontSize: '0.82rem', color: 'var(--aos-muted)' }}>
          {locale === 'ar' ? 'تغييرات غير محفوظة' : 'Unsaved changes'}
        </p>
      ) : null}
      {message ? <FeedbackBanner tone={message.tone} message={message.text} /> : null}

      <label className="aos-field">
        <span>{locale === 'ar' ? 'اسم الأكاديمية' : 'Academy name'}</span>
        <input
          value={form.academyName}
          onChange={(e) => {
            setForm((f) => ({ ...f, academyName: e.target.value }))
            setDirty(true)
          }}
          required
        />
      </label>
      <label className="aos-field">
        <span>{locale === 'ar' ? 'البريد العام' : 'Public contact email'}</span>
        <input
          type="email"
          value={form.contactEmail}
          onChange={(e) => {
            setForm((f) => ({ ...f, contactEmail: e.target.value }))
            setDirty(true)
          }}
          required
        />
      </label>
      <label className="aos-field">
        <span>{locale === 'ar' ? 'اللغة الافتراضية' : 'Default locale'}</span>
        <select
          value={form.defaultLocale}
          onChange={(e) => {
            setForm((f) => ({ ...f, defaultLocale: e.target.value as 'ar' | 'en' }))
            setDirty(true)
          }}
        >
          <option value="ar">{t(locale, 'localeAr')}</option>
          <option value="en">English</option>
        </select>
      </label>
      <fieldset className="aos-field">
        <span>{locale === 'ar' ? 'عملات العرض' : 'Display currencies'}</span>
        {DISPLAY_CURRENCIES.map((currency) => (
          <label key={currency} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <input
              type="checkbox"
              checked={form.supportedDisplayCurrencies.includes(currency)}
              onChange={(e) => {
                setForm((f) => {
                  const set = new Set(f.supportedDisplayCurrencies)
                  if (e.target.checked) set.add(currency)
                  else set.delete(currency)
                  return { ...f, supportedDisplayCurrencies: [...set] }
                })
                setDirty(true)
              }}
            />
            {currency}
          </label>
        ))}
      </fieldset>
      <label className="aos-field">
        <span>{locale === 'ar' ? 'ملاحظة دعم (عربي)' : 'Support note (Arabic)'}</span>
        <textarea
          rows={3}
          value={form.publicSupportNoteAr ?? ''}
          onChange={(e) => {
            setForm((f) => ({ ...f, publicSupportNoteAr: e.target.value }))
            setDirty(true)
          }}
        />
      </label>
      <label className="aos-field">
        <span>{locale === 'ar' ? 'ملاحظة دعم (إنجليزي)' : 'Support note (English)'}</span>
        <textarea
          rows={3}
          value={form.publicSupportNoteEn ?? ''}
          onChange={(e) => {
            setForm((f) => ({ ...f, publicSupportNoteEn: e.target.value }))
            setDirty(true)
          }}
        />
      </label>
      <button type="submit" className="aos-btn" disabled={pending}>
        {t(locale, 'save')}
      </button>
    </form>
  )
}