'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { saveAcademySettings, type AcademySettingsInput } from '@/academy-os/actions/settings'
import { FeedbackRegion } from '@/academy-os/components/FeedbackBanner'
import { Button } from '@/academy-os/components/ui/Button'
import { Field } from '@/academy-os/components/ui/Field'
import { SaveStatus, type SaveState } from '@/academy-os/components/ui/SaveStatus'
import { useUnsavedGuard } from '@/academy-os/components/ui/useUnsavedGuard'
import { t, type OsLocale } from '@/academy-os/i18n/messages'
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'

export function AcademySettingsEditor({ locale, initial }: { locale: OsLocale; initial: AcademySettingsInput }) {
  const router = useRouter()
  const [form, setForm] = useState(initial)
  const [dirty, setDirty] = useState(false)
  const [result, setResult] = useState<'saved' | 'error' | null>(null)
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [pending, start] = useTransition()
  useUnsavedGuard(dirty)

  const update = (patch: Partial<AcademySettingsInput>) => {
    setForm((f) => ({ ...f, ...patch }))
    setDirty(true)
    setResult(null)
  }
  const saveState: SaveState = pending ? 'saving' : dirty ? 'dirty' : (result ?? 'idle')

  return (
    <form
      className="os-editor"
      onSubmit={(e) => {
        e.preventDefault()
        setFeedback(null)
        start(async () => {
          try {
            await saveAcademySettings(form)
            setDirty(false)
            setResult('saved')
            setFeedback({ tone: 'ok', text: t(locale, 'settingsSaved') })
            router.refresh()
          } catch (err) {
            setResult('error')
            setFeedback({ tone: 'error', text: err instanceof Error ? err.message : t(locale, 'saveFailed') })
          }
        })
      }}
    >
      <div className="os-editor__feedback">
        <FeedbackRegion feedback={feedback} onDismiss={() => setFeedback(null)} dismissLabel={t(locale, 'dismiss')} />
      </div>
      <div className="os-editor__body">
        <section className="os-form-section" aria-labelledby="settings-general">
          <h2 className="os-form-section__title" id="settings-general">
            {t(locale, 'settingsGeneral')}
          </h2>
          <div className="os-form-grid">
            <Field id="settings-name" label={t(locale, 'fieldAcademyName')}>
              <input
                className="os-input"
                value={form.academyName}
                onChange={(e) => update({ academyName: e.target.value })}
                required
              />
            </Field>
            <Field id="settings-email" label={t(locale, 'fieldContactEmail')} hint={t(locale, 'fieldContactEmailHint')}>
              <input
                className="os-input"
                type="email"
                dir="ltr"
                autoComplete="email"
                value={form.contactEmail}
                onChange={(e) => update({ contactEmail: e.target.value })}
                required
              />
            </Field>
            <Field id="settings-locale" label={t(locale, 'fieldDefaultLocale')}>
              <select
                className="os-select"
                value={form.defaultLocale}
                onChange={(e) => update({ defaultLocale: e.target.value as 'ar' | 'en' })}
              >
                <option value="ar">{t(locale, 'localeAr')}</option>
                <option value="en">{t(locale, 'localeEn')}</option>
              </select>
            </Field>
          </div>
        </section>

        <section className="os-form-section" aria-labelledby="settings-currencies">
          <h2 className="os-form-section__title" id="settings-currencies">
            {t(locale, 'fieldDisplayCurrencies')}
          </h2>
          <p className="os-form-section__desc">{t(locale, 'fieldDisplayCurrenciesHint')}</p>
          <fieldset className="os-check-group">
            <legend className="os-visually-hidden">{t(locale, 'fieldDisplayCurrencies')}</legend>
            {DISPLAY_CURRENCIES.map((currency) => (
              <label key={currency} className="os-check">
                <input
                  type="checkbox"
                  checked={form.supportedDisplayCurrencies.includes(currency)}
                  onChange={(e) => {
                    const set = new Set(form.supportedDisplayCurrencies)
                    if (e.target.checked) set.add(currency)
                    else set.delete(currency)
                    update({ supportedDisplayCurrencies: DISPLAY_CURRENCIES.filter((c) => set.has(c)) })
                  }}
                />
                <span className="os-mono">{currency}</span>
              </label>
            ))}
          </fieldset>
        </section>

        <section className="os-form-section" aria-labelledby="settings-support">
          <h2 className="os-form-section__title" id="settings-support">
            {t(locale, 'settingsSupportNote')}
          </h2>
          <p className="os-form-section__desc">{t(locale, 'settingsSupportNoteHint')}</p>
          <div className="os-form-grid">
            <Field id="settings-note-ar" label={t(locale, 'fieldSupportNoteAr')} optionalLabel={t(locale, 'optional')}>
              <textarea
                className="os-textarea"
                dir="rtl"
                rows={3}
                value={form.publicSupportNoteAr ?? ''}
                onChange={(e) => update({ publicSupportNoteAr: e.target.value })}
              />
            </Field>
            <Field id="settings-note-en" label={t(locale, 'fieldSupportNoteEn')} optionalLabel={t(locale, 'optional')}>
              <textarea
                className="os-textarea"
                dir="ltr"
                rows={3}
                value={form.publicSupportNoteEn ?? ''}
                onChange={(e) => update({ publicSupportNoteEn: e.target.value })}
              />
            </Field>
          </div>
        </section>
      </div>
      <div className="os-editor-bar">
        <SaveStatus state={saveState} locale={locale} />
        <Button type="submit" loading={pending}>
          {t(locale, 'save')}
        </Button>
      </div>
    </form>
  )
}
