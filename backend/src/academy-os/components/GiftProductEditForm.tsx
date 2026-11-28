'use client'

import { useState, useTransition } from 'react'

import { saveGiftProductBasics } from '@/academy-os/actions/gifts'

type Props = {
  productId: number
  locale: 'ar' | 'en'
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
  const [pending, start] = useTransition()
  const [state, setState] = useState(initial)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const t = (en: string, ar: string) => (locale === 'ar' ? ar : en)

  function save() {
    setMessage(null)
    setError(null)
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
        setMessage(t('Product saved.', 'تم حفظ المنتج.'))
      } catch (err) {
        setError(err instanceof Error ? err.message : t('Save failed.', 'فشل الحفظ.'))
      }
    })
  }

  return (
    <div className="aos-card aos-stack">
      <label className="aos-field">
        <span>{t('Status', 'الحالة')}</span>
        <select
          className="aos-input"
          value={state.status}
          onChange={(e) => setState((s) => ({ ...s, status: e.target.value as typeof state.status }))}
        >
          <option value="draft">{t('Draft', 'مسودة')}</option>
          <option value="published">{t('Published', 'منشور')}</option>
          <option value="archived">{t('Archived', 'مؤرشف')}</option>
        </select>
      </label>
      <label className="aos-field">
        <span>{t('Sort order', 'الترتيب')}</span>
        <input
          className="aos-input"
          type="number"
          value={state.sortOrder}
          onChange={(e) => setState((s) => ({ ...s, sortOrder: Number(e.target.value) }))}
        />
      </label>
      <label className="aos-field aos-field--row">
        <input
          type="checkbox"
          checked={state.commercialReady}
          onChange={(e) => setState((s) => ({ ...s, commercialReady: e.target.checked }))}
        />
        <span>{t('Commercial ready (client flag)', 'جاهز تجارياً (قرار العميل)')}</span>
      </label>
      <label className="aos-field aos-field--row">
        <input
          type="checkbox"
          checked={state.publicListing}
          onChange={(e) => setState((s) => ({ ...s, publicListing: e.target.checked }))}
        />
        <span>{t('Public listing', 'عرض عام')}</span>
      </label>
      <label className="aos-field">
        <span>{t('Title (AR)', 'العنوان (عربي)')}</span>
        <input
          className="aos-input"
          value={state.titleAr}
          onChange={(e) => setState((s) => ({ ...s, titleAr: e.target.value }))}
        />
      </label>
      <label className="aos-field">
        <span>{t('Title (EN)', 'العنوان (إنجليزي)')}</span>
        <input
          className="aos-input"
          value={state.titleEn}
          onChange={(e) => setState((s) => ({ ...s, titleEn: e.target.value }))}
        />
      </label>
      <button type="button" className="aos-btn" disabled={pending} onClick={save}>
        {t('Save', 'حفظ')}
      </button>
      {message ? <p className="aos-hint">{message}</p> : null}
      {error ? <p className="aos-hint aos-hint--error">{error}</p> : null}
    </div>
  )
}