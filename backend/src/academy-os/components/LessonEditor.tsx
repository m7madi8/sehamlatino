'use client'

import { RefreshCw } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { saveLesson, syncLessonBunnyMetadata, type LessonEditorInput } from '@/academy-os/actions/lessons'
import { FeedbackRegion } from '@/academy-os/components/FeedbackBanner'
import { Button, ButtonLink } from '@/academy-os/components/ui/Button'
import { Field } from '@/academy-os/components/ui/Field'
import { NumberInput } from '@/academy-os/components/ui/NumberInput'
import { SaveStatus, type SaveState } from '@/academy-os/components/ui/SaveStatus'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { useUnsavedGuard } from '@/academy-os/components/ui/useUnsavedGuard'
import { t, tf, type OsLocale } from '@/academy-os/i18n/messages'

type Feedback = { tone: 'ok' | 'error'; text: string } | null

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
  videoMeta?: { configurationStatus?: string; verificationStatus?: string; durationSeconds?: number | null }
}) {
  const router = useRouter()
  const [form, setForm] = useState(initial)
  const [dirty, setDirty] = useState(false)
  const [result, setResult] = useState<'saved' | 'error' | null>(null)
  const [feedback, setFeedback] = useState<Feedback>(null)
  const [saving, startSave] = useTransition()
  const [syncing, startSync] = useTransition()
  useUnsavedGuard(dirty)

  const update = (patch: Partial<LessonEditorInput>) => {
    setForm((f) => ({ ...f, ...patch }))
    setDirty(true)
    setResult(null)
  }

  const saveState: SaveState = saving ? 'saving' : dirty ? 'dirty' : (result ?? 'idle')
  const backHref = `/os/courses/${courseId ?? initial.courseId}/edit`

  const onSave = () => {
    setFeedback(null)
    startSave(async () => {
      try {
        const saved = await saveLesson(lessonId, form)
        setDirty(false)
        setResult('saved')
        setFeedback({ tone: 'ok', text: t(locale, 'lessonSaved') })
        if (!lessonId) router.replace(`/os/lessons/${saved.id}/edit`)
        else router.refresh()
      } catch (err) {
        setResult('error')
        setFeedback({ tone: 'error', text: err instanceof Error ? err.message : t(locale, 'saveFailed') })
      }
    })
  }

  const onSync = () => {
    if (!lessonId) return
    setFeedback(null)
    startSync(async () => {
      try {
        await syncLessonBunnyMetadata(lessonId)
        setFeedback({ tone: 'ok', text: t(locale, 'metadataSynced') })
        router.refresh()
      } catch (err) {
        setFeedback({ tone: 'error', text: err instanceof Error ? err.message : t(locale, 'actionFailed') })
      }
    })
  }

  return (
    <div className="os-editor-layout">
      <div className="os-editor">
        <div className="os-editor__feedback">
          <FeedbackRegion feedback={feedback} onDismiss={() => setFeedback(null)} dismissLabel={t(locale, 'dismiss')} />
        </div>
        <div className="os-editor__body">
          <section className="os-form-section" aria-labelledby="lesson-basics">
            <h2 className="os-form-section__title" id="lesson-basics">
              {t(locale, 'tabOverview')}
            </h2>
            <div className="os-form-grid">
              <Field id="lesson-order" label={t(locale, 'fieldLessonOrder')}>
                <NumberInput value={form.sortOrder} onValueChange={(n) => update({ sortOrder: n ?? 0 })} />
              </Field>
              <Field id="lesson-status" label={t(locale, 'fieldLessonStatus')}>
                <select
                  className="os-select"
                  value={form.status}
                  onChange={(e) => update({ status: e.target.value as LessonEditorInput['status'] })}
                >
                  <option value="draft">{t(locale, 'draft')}</option>
                  <option value="published">{t(locale, 'published')}</option>
                </select>
              </Field>
            </div>
          </section>

          <section className="os-form-section" aria-labelledby="lesson-ar">
            <h2 className="os-form-section__title" id="lesson-ar">
              {t(locale, 'sectionArabic')}
            </h2>
            <div className="os-form-grid">
              <Field id="lesson-title-ar" label={t(locale, 'fieldTitle')} className="is-full">
                <input
                  className="os-input"
                  dir="rtl"
                  value={form.contentAr.title}
                  onChange={(e) => update({ contentAr: { ...form.contentAr, title: e.target.value } })}
                />
              </Field>
              <Field
                id="lesson-description-ar"
                label={t(locale, 'fieldDescription')}
                optionalLabel={t(locale, 'optional')}
                className="is-full"
              >
                <textarea
                  className="os-textarea"
                  dir="rtl"
                  rows={4}
                  value={form.contentAr.description ?? ''}
                  onChange={(e) => update({ contentAr: { ...form.contentAr, description: e.target.value } })}
                />
              </Field>
            </div>
          </section>

          <section className="os-form-section" aria-labelledby="lesson-en">
            <h2 className="os-form-section__title" id="lesson-en">
              {t(locale, 'sectionEnglish')}
            </h2>
            <div className="os-form-grid">
              <Field id="lesson-title-en" label={t(locale, 'fieldTitle')} className="is-full">
                <input
                  className="os-input"
                  dir="ltr"
                  value={form.contentEn.title}
                  onChange={(e) => update({ contentEn: { ...form.contentEn, title: e.target.value } })}
                />
              </Field>
              <Field
                id="lesson-description-en"
                label={t(locale, 'fieldDescription')}
                optionalLabel={t(locale, 'optional')}
                className="is-full"
              >
                <textarea
                  className="os-textarea"
                  dir="ltr"
                  rows={4}
                  value={form.contentEn.description ?? ''}
                  onChange={(e) => update({ contentEn: { ...form.contentEn, description: e.target.value } })}
                />
              </Field>
            </div>
          </section>

          <section className="os-form-section" aria-labelledby="lesson-video">
            <h2 className="os-form-section__title" id="lesson-video">
              {t(locale, 'videoSection')}
            </h2>
            <p className="os-form-section__desc">{t(locale, 'videoSectionLead')}</p>
            <div className="os-form-grid">
              <Field id="lesson-video-id" label={t(locale, 'fieldVideoId')}>
                <input
                  className="os-input os-mono"
                  dir="ltr"
                  spellCheck={false}
                  value={form.bunnyVideoId ?? ''}
                  onChange={(e) => update({ bunnyVideoId: e.target.value })}
                />
              </Field>
              <Field id="lesson-library-id" label={t(locale, 'fieldLibraryId')} optionalLabel={t(locale, 'optional')}>
                <input
                  className="os-input os-mono"
                  dir="ltr"
                  spellCheck={false}
                  value={form.bunnyLibraryId ?? ''}
                  onChange={(e) => update({ bunnyLibraryId: e.target.value })}
                />
              </Field>
            </div>
          </section>
        </div>

        <div className="os-editor-bar">
          <SaveStatus state={saveState} locale={locale} />
          <div className="os-cluster">
            <ButtonLink href={backHref} variant="quiet">
              {t(locale, 'cancel')}
            </ButtonLink>
            <Button onClick={onSave} loading={saving} disabled={syncing}>
              {t(locale, 'save')}
            </Button>
          </div>
        </div>
      </div>

      {lessonId && videoMeta ? (
        <aside className="os-editor-layout__side">
          <section className="os-panel" aria-labelledby="lesson-video-status">
            <div className="os-panel__head">
              <h2 className="os-panel__title" id="lesson-video-status">
                {t(locale, 'colVideo')}
              </h2>
            </div>
            <div className="os-panel__body os-stack os-stack--sm">
              <dl className="os-kv os-kv--compact">
                <dt>{t(locale, 'colVideo')}</dt>
                <dd>
                  <EnumBadge domain="videoConfiguration" value={videoMeta.configurationStatus} locale={locale} />
                </dd>
                <dt>{t(locale, 'colVerification')}</dt>
                <dd>
                  <EnumBadge domain="videoVerification" value={videoMeta.verificationStatus} locale={locale} />
                </dd>
                <dt>{t(locale, 'videoDuration')}</dt>
                <dd className="os-num">
                  {videoMeta.durationSeconds != null
                    ? tf(locale, 'secondsValue', { n: videoMeta.durationSeconds })
                    : t(locale, 'notSet')}
                </dd>
              </dl>
              <Button variant="secondary" size="sm" block onClick={onSync} loading={syncing} disabled={saving}>
                {syncing ? null : <RefreshCw size={16} aria-hidden />}
                {t(locale, 'syncFromBunny')}
              </Button>
            </div>
          </section>
        </aside>
      ) : null}
    </div>
  )
}
