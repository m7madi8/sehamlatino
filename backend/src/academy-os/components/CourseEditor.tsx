'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import React, { useCallback, useMemo, useState, useTransition } from 'react'

import { saveCourse, type CourseEditorInput } from '@/academy-os/actions/courses'
import { FeedbackBanner } from '@/academy-os/components/FeedbackBanner'
import { t, type OsLocale } from '@/academy-os/i18n/messages'

type Tab = 'overview' | 'ar' | 'en' | 'media' | 'pricing' | 'lessons' | 'publication'

export function CourseEditor({
  locale,
  courseId,
  initial,
  lessons,
  coverPreviewUrl,
}: {
  locale: OsLocale
  courseId: number | null
  initial: CourseEditorInput
  lessons?: { id: number; title: string; sortOrder: number; status: string }[]
  coverPreviewUrl?: string | null
}) {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('overview')
  const [form, setForm] = useState(initial)
  const [dirty, setDirty] = useState(false)
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [pending, start] = useTransition()
  const [coverUrl, setCoverUrl] = useState(coverPreviewUrl ?? '')

  const markDirty = useCallback(<K extends keyof CourseEditorInput>(key: K, value: CourseEditorInput[K]) => {
    setForm((f) => ({ ...f, [key]: value }))
    setDirty(true)
  }, [])

  const tabs: { id: Tab; label: string }[] = useMemo(
    () => [
      { id: 'overview', label: locale === 'ar' ? 'نظرة عامة' : 'Overview' },
      { id: 'ar', label: locale === 'ar' ? 'المحتوى — عربي' : 'Content — Arabic' },
      { id: 'en', label: locale === 'ar' ? 'المحتوى — إنجليزي' : 'Content — English' },
      { id: 'media', label: locale === 'ar' ? 'الوسائط' : 'Media' },
      { id: 'pricing', label: locale === 'ar' ? 'الأسعار والوصول' : 'Pricing & access' },
      { id: 'lessons', label: t(locale, 'navLessons') },
      { id: 'publication', label: locale === 'ar' ? 'النشر' : 'Publication' },
    ],
    [locale],
  )

  const onSave = () => {
    setMessage(null)
    start(async () => {
      try {
        const result = await saveCourse(courseId, form)
        setDirty(false)
        setMessage({
          tone: 'ok',
          text: locale === 'ar' ? 'تم حفظ الكورس.' : 'Course saved.',
        })
        if (!courseId) router.replace(`/os/courses/${result.id}/edit`)
        else router.refresh()
      } catch (err) {
        setMessage({
          tone: 'error',
          text: err instanceof Error ? err.message : t(locale, 'error'),
        })
      }
    })
  }

  const uploadCover = async (file: File) => {
    const body = new FormData()
    body.set('file', file)
    body.set('usage', 'course-cover')
    body.set('alt', form.contentAr.title || form.slug || 'cover')
    const res = await fetch('/os/api/media', { method: 'POST', body })
    if (!res.ok) throw new Error(locale === 'ar' ? 'تعذّر رفع الصورة.' : 'Could not upload image.')
    const json = (await res.json()) as { id: number; url?: string; thumbnailURL?: string }
    markDirty('coverImageId', json.id)
    setCoverUrl(json.thumbnailURL ?? json.url ?? '')
  }

  return (
    <div className="aos-card">
      <div className="aos-actions" style={{ marginBottom: '1rem' }}>
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`aos-btn aos-btn--sm ${tab === item.id ? '' : 'aos-btn--ghost'}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {dirty ? (
        <p style={{ fontSize: '0.82rem', color: 'var(--aos-muted)', margin: '0 0 0.75rem' }}>
          {locale === 'ar' ? 'تغييرات غير محفوظة' : 'Unsaved changes'}
        </p>
      ) : null}
      {message ? <FeedbackBanner tone={message.tone} message={message.text} /> : null}

      {tab === 'overview' ? (
        <OverviewFields locale={locale} form={form} markDirty={markDirty} isNew={courseId === null} />
      ) : null}
      {tab === 'ar' ? <ContentFields locale={locale} which="contentAr" form={form} markDirty={markDirty} /> : null}
      {tab === 'en' ? <ContentFields locale={locale} which="contentEn" form={form} markDirty={markDirty} /> : null}
      {tab === 'media' ? (
        <div>
          {coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={coverUrl} alt="" style={{ maxWidth: 220, borderRadius: 8, marginBottom: '1rem' }} />
          ) : null}
          <label className="aos-field">
            <span>{locale === 'ar' ? 'صورة الغلاف' : 'Cover image'}</span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void uploadCover(f).catch((err) => setMessage({ tone: 'error', text: String(err) }))
              }}
            />
          </label>
        </div>
      ) : null}
      {tab === 'pricing' ? <PricingFields locale={locale} form={form} setForm={setForm} setDirty={setDirty} /> : null}
      {tab === 'lessons' ? (
        <div>
          {courseId ? (
            <>
              <Link href={`/os/lessons/new?courseId=${courseId}`} className="aos-btn aos-btn--sm">
                {locale === 'ar' ? 'درس جديد' : 'New lesson'}
              </Link>
              <ul style={{ marginTop: '1rem' }}>
                {(lessons ?? []).map((l) => (
                  <li key={l.id} style={{ marginBottom: '0.35rem' }}>
                    <Link href={`/os/lessons/${l.id}/edit`}>
                      {l.sortOrder}. {l.title} ({l.status})
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="aos-lead">{locale === 'ar' ? 'احفظي الكورس أولاً لإضافة الدروس.' : 'Save the course first to add lessons.'}</p>
          )}
        </div>
      ) : null}
      {tab === 'publication' ? <PublicationFields locale={locale} form={form} markDirty={markDirty} /> : null}

      <div className="aos-actions" style={{ marginTop: '1.25rem' }}>
        <button type="button" className="aos-btn" disabled={pending} onClick={onSave} data-testid="course-save">
          {t(locale, 'save')}
        </button>
        <Link href="/os/courses" className="aos-btn aos-btn--ghost">
          {t(locale, 'cancel')}
        </Link>
      </div>
    </div>
  )
}

function OverviewFields({
  locale,
  form,
  markDirty,
  isNew,
}: {
  locale: OsLocale
  form: CourseEditorInput
  markDirty: <K extends keyof CourseEditorInput>(key: K, value: CourseEditorInput[K]) => void
  isNew?: boolean
}) {
  return (
    <div className="aos-grid-fields">
      {isNew ? (
        <>
          <label className="aos-field" style={{ gridColumn: '1 / -1' }}>
            <span>{locale === 'ar' ? 'العنوان (عربي)' : 'Title (Arabic)'}</span>
            <input
              data-testid="course-title-ar"
              value={form.contentAr.title}
              onChange={(e) => markDirty('contentAr', { ...form.contentAr, title: e.target.value })}
              required
            />
          </label>
          <label className="aos-field" style={{ gridColumn: '1 / -1' }}>
            <span>{locale === 'ar' ? 'العنوان (إنجليزي)' : 'Title (English)'}</span>
            <input
              data-testid="course-title-en"
              value={form.contentEn.title}
              onChange={(e) => markDirty('contentEn', { ...form.contentEn, title: e.target.value })}
            />
          </label>
        </>
      ) : null}
      <label className="aos-field">
        <span>Slug</span>
        <input
          data-testid="course-slug"
          value={form.slug}
          onChange={(e) => markDirty('slug', e.target.value)}
          required
        />
      </label>
      <label className="aos-field">
        <span>{locale === 'ar' ? 'المستوى' : 'Level'}</span>
        <select value={form.level} onChange={(e) => markDirty('level', e.target.value as CourseEditorInput['level'])}>
          <option value="beginner">{locale === 'ar' ? 'مبتدئ' : 'Beginner'}</option>
          <option value="intermediate">{locale === 'ar' ? 'متوسط' : 'Intermediate'}</option>
          <option value="advanced">{locale === 'ar' ? 'متقدم' : 'Advanced'}</option>
        </select>
      </label>
      <label className="aos-field">
        <span>{locale === 'ar' ? 'ترتيب العرض' : 'Sort order'}</span>
        <input
          type="number"
          value={form.sortOrder}
          onChange={(e) => markDirty('sortOrder', Number(e.target.value))}
        />
      </label>
      <label className="aos-field" style={{ flexDirection: 'row', alignItems: 'center', gap: '0.5rem' }}>
        <input type="checkbox" checked={form.featured} onChange={(e) => markDirty('featured', e.target.checked)} />
        <span>{locale === 'ar' ? 'مميز في الكتالوج' : 'Featured'}</span>
      </label>
    </div>
  )
}

function ContentFields({
  locale,
  which,
  form,
  markDirty,
}: {
  locale: OsLocale
  which: 'contentAr' | 'contentEn'
  form: CourseEditorInput
  markDirty: <K extends keyof CourseEditorInput>(key: K, value: CourseEditorInput[K]) => void
}) {
  const content = form[which]
  const setContent = (next: CourseEditorInput[typeof which]) => markDirty(which, next)
  return (
    <div>
      <label className="aos-field">
        <span>{locale === 'ar' ? 'العنوان' : 'Title'}</span>
        <input
          data-testid={which === 'contentAr' ? 'course-title-ar' : 'course-title-en'}
          value={content.title}
          onChange={(e) => setContent({ ...content, title: e.target.value })}
          required
        />
      </label>
      <label className="aos-field">
        <span>{locale === 'ar' ? 'العنوان الفرعي' : 'Subtitle'}</span>
        <input value={content.subtitle ?? ''} onChange={(e) => setContent({ ...content, subtitle: e.target.value })} />
      </label>
      <label className="aos-field">
        <span>{locale === 'ar' ? 'وصف قصير' : 'Short description'}</span>
        <textarea
          rows={3}
          value={content.shortDescription ?? ''}
          onChange={(e) => setContent({ ...content, shortDescription: e.target.value })}
        />
      </label>
      <label className="aos-field">
        <span>{locale === 'ar' ? 'الوصف' : 'Description'}</span>
        <textarea
          rows={6}
          value={content.description ?? ''}
          onChange={(e) => setContent({ ...content, description: e.target.value })}
        />
      </label>
    </div>
  )
}

function PricingFields({
  locale,
  form,
  setForm,
  setDirty,
}: {
  locale: OsLocale
  form: CourseEditorInput
  setForm: React.Dispatch<React.SetStateAction<CourseEditorInput>>
  setDirty: (v: boolean) => void
}) {
  return (
    <div>
      <p style={{ fontSize: '0.85rem', color: 'var(--aos-muted)' }}>
        {locale === 'ar'
          ? 'الأسعار للعرض فقط — لا تفعيل للشراء أو الدفع من هنا.'
          : 'Display prices only — checkout and payment acceptance stay disabled.'}
      </p>
      {form.pricing.map((row, idx) => (
        <div key={row.currency} className="aos-card" style={{ padding: '0.75rem' }}>
          <strong>{row.currency}</strong>
          <label className="aos-field">
            <span>{locale === 'ar' ? 'المبلغ (وحدات صغرى)' : 'Amount (minor units)'}</span>
            <input
              type="number"
              value={row.amountMinor}
              onChange={(e) => {
                const pricing = [...form.pricing]
                pricing[idx] = { ...row, amountMinor: Number(e.target.value) }
                setForm((f) => ({ ...f, pricing }))
                setDirty(true)
              }}
            />
          </label>
          <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <input
              type="checkbox"
              checked={row.enabled}
              onChange={(e) => {
                const pricing = [...form.pricing]
                pricing[idx] = { ...row, enabled: e.target.checked }
                setForm((f) => ({ ...f, pricing }))
                setDirty(true)
              }}
            />
            <span>{locale === 'ar' ? 'معروض على الموقع' : 'Shown on site'}</span>
          </label>
        </div>
      ))}
      <label className="aos-field">
        <span>{locale === 'ar' ? 'مدة الوصول' : 'Access duration'}</span>
        <select
          value={form.accessDuration.kind}
          onChange={(e) => {
            setForm((f) => ({
              ...f,
              accessDuration: { ...f.accessDuration, kind: e.target.value as CourseEditorInput['accessDuration']['kind'] },
            }))
            setDirty(true)
          }}
        >
          <option value="calendar_months">{locale === 'ar' ? 'أشهر تقويمية' : 'Calendar months'}</option>
          <option value="fixed_days">{locale === 'ar' ? 'أيام ثابتة' : 'Fixed days'}</option>
          <option value="lifetime">{locale === 'ar' ? 'مدى الحياة' : 'Lifetime'}</option>
        </select>
      </label>
      {form.accessDuration.kind !== 'lifetime' ? (
        <label className="aos-field">
          <span>{locale === 'ar' ? 'القيمة' : 'Value'}</span>
          <input
            type="number"
            value={form.accessDuration.value ?? ''}
            onChange={(e) => {
              setForm((f) => ({
                ...f,
                accessDuration: { ...f.accessDuration, value: Number(e.target.value) },
              }))
              setDirty(true)
            }}
          />
        </label>
      ) : null}
    </div>
  )
}

function PublicationFields({
  locale,
  form,
  markDirty,
}: {
  locale: OsLocale
  form: CourseEditorInput
  markDirty: <K extends keyof CourseEditorInput>(key: K, value: CourseEditorInput[K]) => void
}) {
  return (
    <div>
      <label className="aos-field">
        <span>{locale === 'ar' ? 'حالة النشر' : 'Publication status'}</span>
        <select value={form.status} onChange={(e) => markDirty('status', e.target.value as CourseEditorInput['status'])}>
          <option value="draft">{t(locale, 'draft')}</option>
          <option value="coming_soon">{t(locale, 'comingSoon')}</option>
          <option value="published">{t(locale, 'published')}</option>
          <option value="archived">{t(locale, 'archived')}</option>
        </select>
      </label>
      <label className="aos-field">
        <span>{locale === 'ar' ? 'الظهور في الكتالوج' : 'Catalog visibility'}</span>
        <select
          value={form.visibility}
          onChange={(e) => markDirty('visibility', e.target.value as CourseEditorInput['visibility'])}
        >
          <option value="private">{locale === 'ar' ? 'خاص (طاقم فقط)' : 'Private (staff)'}</option>
          <option value="public">{locale === 'ar' ? 'ظهور عام' : 'Public catalog'}</option>
        </select>
      </label>
      <div className="aos-card" style={{ background: 'rgba(201, 164, 108, 0.12)' }}>
        <p style={{ margin: 0, fontSize: '0.9rem' }}>
          {locale === 'ar'
            ? 'التفعيل التجاري (الشراء عبر الدفع) غير متاح في هذه المرحلة — يبقى commercialReady و purchasable معطّلين.'
            : 'Commercial checkout is not available in this phase — commercialReady and purchasable remain disabled.'}
        </p>
      </div>
    </div>
  )
}