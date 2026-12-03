'use client'

import { Check, ImagePlus, Lock, Plus } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import React, { useCallback, useState, useTransition } from 'react'

import { saveCourse, type CourseEditorInput } from '@/academy-os/actions/courses'
import { FeedbackRegion } from '@/academy-os/components/FeedbackBanner'
import { Button, ButtonLink } from '@/academy-os/components/ui/Button'
import { Field } from '@/academy-os/components/ui/Field'
import { NumberInput } from '@/academy-os/components/ui/NumberInput'
import { SaveStatus, type SaveState } from '@/academy-os/components/ui/SaveStatus'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { TabPanel, Tabs } from '@/academy-os/components/ui/Tabs'
import { useUnsavedGuard } from '@/academy-os/components/ui/useUnsavedGuard'
import { dir, intlLocale, t, type OsLocale } from '@/academy-os/i18n/messages'
import { courseReadiness } from '@/academy-os/lib/course-readiness'
import { formatMinorAmount } from '@/academy-os/lib/format'

type Tab = 'overview' | 'ar' | 'en' | 'media' | 'pricing' | 'lessons' | 'publication'
type MarkDirty = <K extends keyof CourseEditorInput>(key: K, value: CourseEditorInput[K]) => void
type LessonRow = { id: number; title: string; sortOrder: number; status: string }

const ID_BASE = 'course-editor'

export function CourseEditor({
  locale,
  courseId,
  initial,
  lessons,
  coverPreviewUrl,
  aside,
}: {
  locale: OsLocale
  courseId: number | null
  initial: CourseEditorInput
  lessons?: LessonRow[]
  coverPreviewUrl?: string | null
  /** Server-rendered panels shown under the readiness checklist. */
  aside?: React.ReactNode
}) {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('overview')
  const [form, setForm] = useState(initial)
  const [dirty, setDirty] = useState(false)
  const [result, setResult] = useState<'saved' | 'error' | null>(null)
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [pending, start] = useTransition()
  const [coverUrl, setCoverUrl] = useState(coverPreviewUrl ?? '')
  const [uploading, setUploading] = useState(false)
  useUnsavedGuard(dirty)

  const markDirty: MarkDirty = useCallback((key, value) => {
    setForm((f) => ({ ...f, [key]: value }))
    setDirty(true)
    setResult(null)
  }, [])

  const tabs: { id: Tab; label: string }[] = [
    { id: 'overview', label: t(locale, 'tabOverview') },
    { id: 'ar', label: t(locale, 'tabContentAr') },
    { id: 'en', label: t(locale, 'tabContentEn') },
    { id: 'media', label: t(locale, 'tabMedia') },
    { id: 'pricing', label: t(locale, 'tabPricing') },
    { id: 'lessons', label: t(locale, 'navLessons') },
    { id: 'publication', label: t(locale, 'tabPublication') },
  ]

  const saveState: SaveState = pending ? 'saving' : dirty ? 'dirty' : (result ?? 'idle')

  const onSave = () => {
    setFeedback(null)
    start(async () => {
      try {
        const saved = await saveCourse(courseId, form)
        setDirty(false)
        setResult('saved')
        setFeedback({ tone: 'ok', text: t(locale, 'courseSaved') })
        if (!courseId) router.replace(`/os/courses/${saved.id}/edit`)
        else router.refresh()
      } catch (err) {
        setResult('error')
        setFeedback({ tone: 'error', text: err instanceof Error ? err.message : t(locale, 'saveFailed') })
      }
    })
  }

  const uploadCover = async (file: File) => {
    setUploading(true)
    setFeedback(null)
    try {
      const body = new FormData()
      body.set('file', file)
      body.set('usage', 'course-cover')
      body.set('alt', form.contentAr.title || form.slug || 'cover')
      const res = await fetch('/os/api/media', { method: 'POST', body })
      if (!res.ok) throw new Error(t(locale, 'coverUploadFailed'))
      const json = (await res.json()) as { id: number; url?: string; thumbnailURL?: string }
      markDirty('coverImageId', json.id)
      setCoverUrl(json.thumbnailURL ?? json.url ?? '')
      setFeedback({ tone: 'ok', text: t(locale, 'coverUploaded') })
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : t(locale, 'coverUploadFailed') })
    } finally {
      setUploading(false)
    }
  }

  const publishedLessons = (lessons ?? []).filter((l) => l.status === 'published').length
  const readiness = courseReadiness({
    titleAr: form.contentAr.title,
    titleEn: form.contentEn.title,
    shortDescriptionAr: form.contentAr.shortDescription,
    hasCover: Boolean(form.coverImageId),
    publishedLessons,
    pricing: form.pricing,
  })

  return (
    <div className="os-editor-layout">
      <div className="os-editor">
        <Tabs
          idBase={ID_BASE}
          label={t(locale, 'editorTabsLabel')}
          tabs={tabs}
          value={tab}
          onChange={setTab}
          dir={dir(locale)}
        />

        <div className="os-editor__feedback">
          <FeedbackRegion feedback={feedback} onDismiss={() => setFeedback(null)} dismissLabel={t(locale, 'dismiss')} />
        </div>

        <TabPanel idBase={ID_BASE} id="overview" hidden={tab !== 'overview'}>
          <OverviewFields locale={locale} form={form} markDirty={markDirty} isNew={courseId === null} />
        </TabPanel>
        <TabPanel idBase={ID_BASE} id="ar" hidden={tab !== 'ar'}>
          <ContentFields locale={locale} which="contentAr" form={form} markDirty={markDirty} />
        </TabPanel>
        <TabPanel idBase={ID_BASE} id="en" hidden={tab !== 'en'}>
          <ContentFields locale={locale} which="contentEn" form={form} markDirty={markDirty} />
        </TabPanel>
        <TabPanel idBase={ID_BASE} id="media" hidden={tab !== 'media'}>
          <div className="os-stack os-stack--sm">
            {coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={coverUrl} alt="" className="os-cover-preview" />
            ) : (
              <div className="os-cover-preview os-cover-preview--empty">
                <ImagePlus size={22} aria-hidden />
                <span>{t(locale, 'noCoverYet')}</span>
              </div>
            )}
            <Field id="course-cover" label={t(locale, 'fieldCoverImage')} hint={t(locale, 'coverHint')}>
              <input
                type="file"
                accept="image/*"
                className="os-input"
                disabled={uploading}
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void uploadCover(f)
                }}
              />
            </Field>
          </div>
        </TabPanel>
        <TabPanel idBase={ID_BASE} id="pricing" hidden={tab !== 'pricing'}>
          <PricingFields locale={locale} form={form} markDirty={markDirty} />
        </TabPanel>
        <TabPanel idBase={ID_BASE} id="lessons" hidden={tab !== 'lessons'}>
          <LessonsTab locale={locale} courseId={courseId} lessons={lessons ?? []} />
        </TabPanel>
        <TabPanel idBase={ID_BASE} id="publication" hidden={tab !== 'publication'}>
          <PublicationFields locale={locale} form={form} markDirty={markDirty} />
        </TabPanel>

        <div className="os-editor-bar">
          <SaveStatus state={saveState} locale={locale} />
          <div className="os-cluster">
            <ButtonLink href="/os/courses" variant="quiet">
              {t(locale, 'cancel')}
            </ButtonLink>
            <Button onClick={onSave} loading={pending} disabled={uploading} data-testid="course-save">
              {t(locale, 'save')}
            </Button>
          </div>
        </div>
      </div>

      <aside className="os-editor-layout__side os-stack" aria-label={t(locale, 'readinessTitle')}>
        <section className="os-panel">
          <div className="os-panel__head">
            <div>
              <h2 className="os-panel__title">{t(locale, 'readinessTitle')}</h2>
              <p className="os-panel__desc">{t(locale, 'readinessLead')}</p>
            </div>
          </div>
          <div className="os-panel__body">
            <ul className="os-checklist">
              {readiness.map((item) => (
                <li key={item.key} className={item.done ? 'is-done' : undefined}>
                  <span className="os-checklist__mark" aria-hidden>
                    {item.done ? <Check size={13} strokeWidth={2.5} /> : null}
                  </span>
                  <span>
                    {t(locale, item.key)}
                    <span className="os-visually-hidden">
                      {' — '}
                      {item.done ? t(locale, 'readinessComplete') : t(locale, 'readinessMissingOne')}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
        {aside}
      </aside>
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
  markDirty: MarkDirty
  isNew?: boolean
}) {
  return (
    <div className="os-form-grid">
      {isNew ? (
        <>
          <Field id="course-new-title-ar" label={t(locale, 'fieldTitleAr')} className="is-full">
            <input
              className="os-input"
              dir="rtl"
              data-testid="course-title-ar"
              value={form.contentAr.title}
              onChange={(e) => markDirty('contentAr', { ...form.contentAr, title: e.target.value })}
              required
            />
          </Field>
          <Field id="course-new-title-en" label={t(locale, 'fieldTitleEn')} className="is-full">
            <input
              className="os-input"
              dir="ltr"
              data-testid="course-title-en"
              value={form.contentEn.title}
              onChange={(e) => markDirty('contentEn', { ...form.contentEn, title: e.target.value })}
            />
          </Field>
        </>
      ) : null}
      <Field id="course-slug" label={t(locale, 'fieldSlug')} hint={t(locale, 'fieldSlugHint')}>
        <input
          className="os-input os-mono"
          dir="ltr"
          data-testid="course-slug"
          value={form.slug}
          onChange={(e) => markDirty('slug', e.target.value)}
          required
          spellCheck={false}
          autoCapitalize="off"
        />
      </Field>
      <Field id="course-level" label={t(locale, 'fieldLevel')}>
        <select
          className="os-select"
          value={form.level}
          onChange={(e) => markDirty('level', e.target.value as CourseEditorInput['level'])}
        >
          <option value="beginner">{t(locale, 'levelBeginner')}</option>
          <option value="intermediate">{t(locale, 'levelIntermediate')}</option>
          <option value="advanced">{t(locale, 'levelAdvanced')}</option>
        </select>
      </Field>
      <Field id="course-sort" label={t(locale, 'fieldSortOrder')}>
        <NumberInput value={form.sortOrder} onValueChange={(n) => markDirty('sortOrder', n ?? 0)} />
      </Field>
      <div className="os-field os-field--check">
        <label className="os-check">
          <input type="checkbox" checked={form.featured} onChange={(e) => markDirty('featured', e.target.checked)} />
          <span>{t(locale, 'fieldFeatured')}</span>
        </label>
      </div>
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
  markDirty: MarkDirty
}) {
  const content = form[which]
  const textDir = which === 'contentAr' ? 'rtl' : 'ltr'
  const setContent = (next: CourseEditorInput[typeof which]) => markDirty(which, next)
  const prefix = `course-${which}`
  return (
    <div className="os-form-grid">
      <Field id={`${prefix}-title`} label={t(locale, 'fieldTitle')} className="is-full">
        <input
          className="os-input"
          dir={textDir}
          data-testid={which === 'contentAr' ? 'course-title-ar' : 'course-title-en'}
          value={content.title}
          onChange={(e) => setContent({ ...content, title: e.target.value })}
          required={which === 'contentAr'}
        />
      </Field>
      <Field id={`${prefix}-subtitle`} label={t(locale, 'fieldSubtitle')} optionalLabel={t(locale, 'optional')} className="is-full">
        <input
          className="os-input"
          dir={textDir}
          value={content.subtitle ?? ''}
          onChange={(e) => setContent({ ...content, subtitle: e.target.value })}
        />
      </Field>
      <Field id={`${prefix}-short`} label={t(locale, 'fieldShortDescription')} className="is-full">
        <textarea
          className="os-textarea"
          dir={textDir}
          rows={3}
          value={content.shortDescription ?? ''}
          onChange={(e) => setContent({ ...content, shortDescription: e.target.value })}
        />
      </Field>
      <Field id={`${prefix}-description`} label={t(locale, 'fieldDescription')} optionalLabel={t(locale, 'optional')} className="is-full">
        <textarea
          className="os-textarea"
          dir={textDir}
          rows={8}
          value={content.description ?? ''}
          onChange={(e) => setContent({ ...content, description: e.target.value })}
        />
      </Field>
    </div>
  )
}

function PricingFields({ locale, form, markDirty }: { locale: OsLocale; form: CourseEditorInput; markDirty: MarkDirty }) {
  const intl = intlLocale(locale)
  const setRow = (idx: number, patch: Partial<CourseEditorInput['pricing'][number]>) => {
    const pricing = form.pricing.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    markDirty('pricing', pricing)
  }
  return (
    <div className="os-stack">
      <p className="os-note">
        <Lock size={16} aria-hidden />
        <span>{t(locale, 'pricingDisplayOnly')}</span>
      </p>
      <div>
        {form.pricing.map((row, idx) => (
          <div key={row.currency} className="os-price-row">
            <span className="os-price-row__currency">{row.currency}</span>
            <Field
              id={`course-price-${row.currency}`}
              label={t(locale, 'fieldAmountMinor')}
              hint={
                row.amountMinor > 0
                  ? formatMinorAmount(row.amountMinor, row.currency, intl)
                  : t(locale, 'fieldAmountMinorHint')
              }
            >
              <NumberInput
                value={row.amountMinor}
                onValueChange={(n) => setRow(idx, { amountMinor: n ?? 0 })}
              />
            </Field>
            <label className="os-check">
              <input type="checkbox" checked={row.enabled} onChange={(e) => setRow(idx, { enabled: e.target.checked })} />
              <span>{t(locale, 'shownOnSite')}</span>
            </label>
          </div>
        ))}
      </div>
      <div className="os-form-grid">
        <Field id="course-access-kind" label={t(locale, 'fieldAccessDuration')}>
          <select
            className="os-select"
            value={form.accessDuration.kind}
            onChange={(e) =>
              markDirty('accessDuration', {
                ...form.accessDuration,
                kind: e.target.value as CourseEditorInput['accessDuration']['kind'],
              })
            }
          >
            <option value="calendar_months">{t(locale, 'durCalendarMonths')}</option>
            <option value="fixed_days">{t(locale, 'durFixedDays')}</option>
            <option value="lifetime">{t(locale, 'durLifetime')}</option>
          </select>
        </Field>
        {form.accessDuration.kind !== 'lifetime' ? (
          <Field id="course-access-value" label={t(locale, 'fieldDurationValue')}>
            <NumberInput
              value={form.accessDuration.value}
              onValueChange={(n) => markDirty('accessDuration', { ...form.accessDuration, value: n ?? 0 })}
            />
          </Field>
        ) : null}
      </div>
    </div>
  )
}

function LessonsTab({ locale, courseId, lessons }: { locale: OsLocale; courseId: number | null; lessons: LessonRow[] }) {
  if (!courseId) return <p className="os-muted">{t(locale, 'saveCourseFirst')}</p>
  return (
    <div className="os-stack os-stack--sm">
      <div className="os-cluster os-cluster--between">
        <p className="os-muted">{lessons.length ? `${lessons.length} · ${t(locale, 'navLessons')}` : t(locale, 'noLessonsYet')}</p>
        <ButtonLink href={`/os/lessons/new?courseId=${courseId}`} variant="secondary" size="sm">
          <Plus size={16} aria-hidden />
          {t(locale, 'newLesson')}
        </ButtonLink>
      </div>
      {lessons.length ? (
        <ol className="os-curriculum">
          {lessons.map((l) => (
            <li key={l.id}>
              <span className="os-curriculum__order" aria-hidden>
                {l.sortOrder}
              </span>
              <span className="os-curriculum__title">
                <Link href={`/os/lessons/${l.id}/edit`}>
                  <span className="os-visually-hidden">{l.sortOrder}. </span>
                  {l.title}
                </Link>
              </span>
              <EnumBadge domain="lessonStatus" value={l.status} locale={locale} />
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  )
}

function PublicationFields({ locale, form, markDirty }: { locale: OsLocale; form: CourseEditorInput; markDirty: MarkDirty }) {
  return (
    <div className="os-stack">
      <div className="os-form-grid">
        <Field id="course-status" label={t(locale, 'fieldPublicationStatus')}>
          <select
            className="os-select"
            value={form.status}
            onChange={(e) => markDirty('status', e.target.value as CourseEditorInput['status'])}
          >
            <option value="draft">{t(locale, 'draft')}</option>
            <option value="coming_soon">{t(locale, 'comingSoon')}</option>
            <option value="published">{t(locale, 'published')}</option>
            <option value="archived">{t(locale, 'archived')}</option>
          </select>
        </Field>
        <Field id="course-visibility" label={t(locale, 'fieldVisibility')}>
          <select
            className="os-select"
            value={form.visibility}
            onChange={(e) => markDirty('visibility', e.target.value as CourseEditorInput['visibility'])}
          >
            <option value="private">{t(locale, 'visPrivate')}</option>
            <option value="public">{t(locale, 'visPublic')}</option>
          </select>
        </Field>
      </div>
      <p className="os-note os-note--accent">
        <Lock size={16} aria-hidden />
        <span>{t(locale, 'commercialLockedNote')}</span>
      </p>
    </div>
  )
}
