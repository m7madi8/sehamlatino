'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { saveGiftProductBasics } from '@/academy-os/actions/gifts'
import { FeedbackRegion } from '@/academy-os/components/FeedbackBanner'
import { Button, ButtonLink } from '@/academy-os/components/ui/Button'
import { Field } from '@/academy-os/components/ui/Field'
import { NumberInput } from '@/academy-os/components/ui/NumberInput'
import { SaveStatus, type SaveState } from '@/academy-os/components/ui/SaveStatus'
import { useUnsavedGuard } from '@/academy-os/components/ui/useUnsavedGuard'
import { t, type OsLocale } from '@/academy-os/i18n/messages'
import { statusOptions } from '@/academy-os/lib/status-labels'

type Props = {
  productId: number
  locale: OsLocale
  initial: {
    status: 'draft' | 'published' | 'archived'
    sortOrder: number
    commercialReady: boolean
    publicListing: boolean
    titleAr: string
    titleEn: string
    descriptionAr: string
    descriptionEn: string
  }
}

export function GiftProductEditForm({ productId, locale, initial }: Props) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [state, setState] = useState(initial)
  const [dirty, setDirty] = useState(false)
  const [result, setResult] = useState<'saved' | 'error' | null>(null)
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  useUnsavedGuard(dirty)

  const update = (patch: Partial<Props['initial']>) => {
    setState((s) => ({ ...s, ...patch }))
    setDirty(true)
    setResult(null)
  }
  const saveState: SaveState = pending ? 'saving' : dirty ? 'dirty' : (result ?? 'idle')

  function save() {
    setFeedback(null)
    start(async () => {
      try {
        await saveGiftProductBasics(productId, {
          status: state.status,
          sortOrder: state.sortOrder,
          availabilityCommercialReady: state.commercialReady,
          availabilityPublicListing: state.publicListing,
          titleAr: state.titleAr,
          titleEn: state.titleEn,
          descriptionAr: state.descriptionAr,
          descriptionEn: state.descriptionEn,
        })
        setDirty(false)
        setResult('saved')
        setFeedback({ tone: 'ok', text: t(locale, 'productSaved') })
        router.refresh()
      } catch (err) {
        setResult('error')
        setFeedback({ tone: 'error', text: err instanceof Error ? err.message : t(locale, 'saveFailed') })
      }
    })
  }

  return (
    <div className="os-editor">
      <div className="os-editor__feedback">
        <FeedbackRegion feedback={feedback} onDismiss={() => setFeedback(null)} dismissLabel={t(locale, 'dismiss')} />
      </div>
      <div className="os-editor__body">
        <section className="os-form-section" aria-labelledby="gift-content">
          <h2 className="os-form-section__title" id="gift-content">
            {t(locale, 'tabOverview')}
          </h2>
          <div className="os-form-grid">
            <Field id="gift-title-ar" label={t(locale, 'fieldTitleAr')}>
              <input className="os-input" dir="rtl" value={state.titleAr} onChange={(e) => update({ titleAr: e.target.value })} />
            </Field>
            <Field id="gift-title-en" label={t(locale, 'fieldTitleEn')}>
              <input className="os-input" dir="ltr" value={state.titleEn} onChange={(e) => update({ titleEn: e.target.value })} />
            </Field>
            <Field id="gift-desc-ar" label={`${t(locale, 'fieldDescription')} — ${t(locale, 'localeAr')}`} optionalLabel={t(locale, 'optional')}>
              <textarea
                className="os-textarea"
                dir="rtl"
                rows={4}
                value={state.descriptionAr}
                onChange={(e) => update({ descriptionAr: e.target.value })}
              />
            </Field>
            <Field id="gift-desc-en" label={`${t(locale, 'fieldDescription')} — ${t(locale, 'localeEn')}`} optionalLabel={t(locale, 'optional')}>
              <textarea
                className="os-textarea"
                dir="ltr"
                rows={4}
                value={state.descriptionEn}
                onChange={(e) => update({ descriptionEn: e.target.value })}
              />
            </Field>
          </div>
        </section>

        <section className="os-form-section" aria-labelledby="gift-publication">
          <h2 className="os-form-section__title" id="gift-publication">
            {t(locale, 'tabPublication')}
          </h2>
          <div className="os-form-grid">
            <Field id="gift-status" label={t(locale, 'fieldPublicationStatus')}>
              <select
                className="os-select"
                value={state.status}
                onChange={(e) => update({ status: e.target.value as Props['initial']['status'] })}
              >
                {statusOptions('giftProductStatus', locale).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="gift-sort" label={t(locale, 'fieldSortOrder')}>
              <NumberInput value={state.sortOrder} onValueChange={(n) => update({ sortOrder: n ?? 0 })} />
            </Field>
            <div className="os-field is-full">
              <label className="os-check">
                <input
                  type="checkbox"
                  checked={state.publicListing}
                  onChange={(e) => update({ publicListing: e.target.checked })}
                />
                <span>{t(locale, 'fieldPublicListing')}</span>
              </label>
            </div>
            <div className="os-field is-full">
              <label className="os-check">
                <input
                  type="checkbox"
                  checked={state.commercialReady}
                  onChange={(e) => update({ commercialReady: e.target.checked })}
                  aria-describedby="gift-commercial-hint"
                />
                <span>
                  {t(locale, 'fieldCommercialReady')}
                  <span className="os-check__hint" id="gift-commercial-hint">
                    {t(locale, 'fieldCommercialReadyHint')}
                  </span>
                </span>
              </label>
            </div>
          </div>
        </section>
      </div>
      <div className="os-editor-bar">
        <SaveStatus state={saveState} locale={locale} />
        <div className="os-cluster">
          <ButtonLink href="/os/gifts/products" variant="quiet">
            {t(locale, 'cancel')}
          </ButtonLink>
          <Button onClick={save} loading={pending}>
            {t(locale, 'save')}
          </Button>
        </div>
      </div>
    </div>
  )
}
