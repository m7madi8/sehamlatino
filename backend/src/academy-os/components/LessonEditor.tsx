'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { saveLesson, syncLessonBunnyMetadata, type LessonEditorInput } from '@/academy-os/actions/lessons'
import { FeedbackBanner } from '@/academy-os/components/FeedbackBanner'
import { t, type OsLocale } from '@/academy-os/i18n/messages'

export function LessonEditor({
  locale,
  lessonId,
  initial,
  courseId,
  videoMeta,
}: {
  locale: OsLocale
  lessonId: number | null
  initial: LessonEditorInput
  courseId?: number
  videoMeta?: { verificationStatus?: string; durationSeconds?: number | null }
}) {
  const router = useRouter()
  const [form, setForm] = useState(initial)
  const [dirty, setDirty] = useState(false)
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [pending, start] = useTransition()

  const onSave = () => {
    setMessage(null)
    start(async () => {
      try {
        const result = await saveLesson(lessonId, form)
        setDirty(false)
        setMessage({ tone: 'ok', text: locale === 'ar' ? 'تم حفظ الدرس.' : 'Lesson saved.' })
        if (!lessonId) router.replace(`/os/lessons/${result.id}/edit`)
        else router.refresh()
      } catch (err) {
        setMessage({ tone: 'error', text: err instanceof Error ? err.message : t(locale, 'error') })
      }
    })
  }

  const onSync = () => {
    if (!lessonId) return
    start(async () => {
      try {
        await syncLessonBunnyMetadata(lessonId)
        setMessage({ tone: 'ok', text: locale === 'ar' ? 'تمت مزامنة البيانات.' : 'Metadata synchronized.' })
        router.refresh()
      } catch (err) {
        setMessage({ tone: 'error', text: err instanceof Error ? err.message : t(locale, 'error') })
      }
    })
  }

  return (
    <div className="aos-card">
      {dirty ? (
        <p style={{ fontSize: '0.82rem', color: 'var(--aos-muted)' }}>
          {locale === 'ar' ? 'تغييرات غير محفوظة' : 'Unsaved changes'}
        </p>
      ) : null}
      {message ? <FeedbackBanner tone={message.tone} message={message.text} /> : null}

      <div className="aos-grid-fields">
        <label className="aos-field">
          <span>{locale === 'ar' ? 'ترتيب الدرس' : 'Lesson order'}</span>
          <input
            type="number"
            min={1}
            value={form.sortOrder}
            onChange={(e) => {
              setForm((f) => ({ ...f, sortOrder: Number(e.target.value) }))
              setDirty(true)
            }}
          />
        </label>
        <label className="aos-field">
          <span>{locale === 'ar' ? 'الحالة' : 'Status'}</span>
          <select
            value={form.status}
            onChange={(e) => {
              setForm((f) => ({ ...f, status: e.target.value as LessonEditorInput['status'] }))
              setDirty(true)
            }}
          >
            <option value="draft">{t(locale, 'draft')}</option>
            <option value="published">{t(locale, 'published')}</option>
          </select>
        </label>
      </div>

      <h3 className="aos-h1" style={{ fontSize: '1rem', marginTop: '1rem' }}>
        {locale === 'ar' ? 'عربي' : 'Arabic'}
      </h3>
      <label className="aos-field">
        <span>{locale === 'ar' ? 'العنوان' : 'Title'}</span>
        <input
          value={form.contentAr.title}
          onChange={(e) => {
            setForm((f) => ({ ...f, contentAr: { ...f.contentAr, title: e.target.value } }))
            setDirty(true)
          }}
        />
      </label>
      <label className="aos-field">
        <span>{locale === 'ar' ? 'الوصف' : 'Description'}</span>
        <textarea
          rows={4}
          value={form.contentAr.description ?? ''}
          onChange={(e) => {
            setForm((f) => ({ ...f, contentAr: { ...f.contentAr, description: e.target.value } }))
            setDirty(true)
          }}
        />
      </label>

      <h3 className="aos-h1" style={{ fontSize: '1rem', marginTop: '1rem' }}>
        English
      </h3>
      <label className="aos-field">
        <span>Title</span>
        <input
          value={form.contentEn.title}
          onChange={(e) => {
            setForm((f) => ({ ...f, contentEn: { ...f.contentEn, title: e.target.value } }))
            setDirty(true)
          }}
        />
      </label>
      <label className="aos-field">
        <span>Description</span>
        <textarea
          rows={4}
          value={form.contentEn.description ?? ''}
          onChange={(e) => {
            setForm((f) => ({ ...f, contentEn: { ...f.contentEn, description: e.target.value } }))
            setDirty(true)
          }}
        />
      </label>

      <h3 className="aos-h1" style={{ fontSize: '1rem', marginTop: '1rem' }}>
        Bunny Stream
      </h3>
      <label className="aos-field">
        <span>{locale === 'ar' ? 'معرّف الفيديو' : 'Video ID'}</span>
        <input
          value={form.bunnyVideoId ?? ''}
          onChange={(e) => {
            setForm((f) => ({ ...f, bunnyVideoId: e.target.value }))
            setDirty(true)
          }}
        />
      </label>
      <label className="aos-field">
        <span>{locale === 'ar' ? 'مكتبة Bunny (اختياري)' : 'Library ID (optional)'}</span>
        <input
          value={form.bunnyLibraryId ?? ''}
          onChange={(e) => {
            setForm((f) => ({ ...f, bunnyLibraryId: e.target.value }))
            setDirty(true)
          }}
        />
      </label>
      {videoMeta ? (
        <p style={{ fontSize: '0.88rem', color: 'var(--aos-muted)' }}>
          {locale === 'ar' ? 'التحقق:' : 'Verification:'} {videoMeta.verificationStatus ?? '—'} ·{' '}
          {locale === 'ar' ? 'المدة (ث):' : 'Duration (s):'} {videoMeta.durationSeconds ?? '—'}
        </p>
      ) : null}
      {lessonId ? (
        <button type="button" className="aos-btn aos-btn--ghost aos-btn--sm" disabled={pending} onClick={onSync}>
          {locale === 'ar' ? 'مزامنة البيانات من Bunny' : 'Sync metadata from Bunny'}
        </button>
      ) : null}

      <LessonEditorActions locale={locale} courseId={courseId ?? initial.courseId} pending={pending} onSave={onSave} />
    </div>
  )
}

function LessonEditorActions({
  locale,
  courseId,
  pending,
  onSave,
}: {
  locale: OsLocale
  courseId: number
  pending: boolean
  onSave: () => void
}) {
  return (
    <div className="aos-actions" style={{ marginTop: '1.25rem' }}>
      <button type="button" className="aos-btn" disabled={pending} onClick={onSave}>
        {t(locale, 'save')}
      </button>
      <Link href={`/os/courses/${courseId}/edit`} className="aos-btn aos-btn--ghost">
        {t(locale, 'cancel')}
      </Link>
    </div>
  )
}