'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, useTransition } from 'react'

import { createAdministrator } from '@/academy-os/actions/admins'
import { FeedbackRegion } from '@/academy-os/components/FeedbackBanner'
import { Button } from '@/academy-os/components/ui/Button'
import { ConfirmDialog } from '@/academy-os/components/ui/ConfirmDialog'
import { Field } from '@/academy-os/components/ui/Field'
import { t, type OsLocale } from '@/academy-os/i18n/messages'

type Draft = { email: string; displayName: string; password: string }

export function AdminInviteForm({ locale }: { locale: OsLocale }) {
  const router = useRouter()
  const formRef = useRef<HTMLFormElement>(null)
  const [pending, start] = useTransition()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)

  const onConfirm = () => {
    if (!draft) return
    start(async () => {
      try {
        await createAdministrator({
          email: draft.email,
          password: draft.password,
          displayName: draft.displayName || undefined,
          role: 'admin',
        })
        setDraft(null)
        formRef.current?.reset()
        setFeedback({ tone: 'ok', text: t(locale, 'adminCreated') })
        router.refresh()
      } catch (err) {
        setDraft(null)
        setFeedback({ tone: 'error', text: err instanceof Error ? err.message : t(locale, 'actionFailed') })
      }
    })
  }

  return (
    <form
      ref={formRef}
      className="os-stack os-stack--sm"
      onSubmit={(e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        setFeedback(null)
        setDraft({
          email: String(fd.get('email') ?? '').trim(),
          displayName: String(fd.get('displayName') ?? '').trim(),
          password: String(fd.get('password') ?? ''),
        })
      }}
    >
      <FeedbackRegion feedback={feedback} onDismiss={() => setFeedback(null)} dismissLabel={t(locale, 'dismiss')} />
      <div className="os-form-grid">
        <Field id="admin-email" label={t(locale, 'email')}>
          <input className="os-input" name="email" type="email" dir="ltr" autoComplete="off" required />
        </Field>
        <Field id="admin-name" label={t(locale, 'fieldDisplayName')} optionalLabel={t(locale, 'optional')}>
          <input className="os-input" name="displayName" type="text" autoComplete="off" />
        </Field>
        <Field id="admin-password" label={t(locale, 'fieldTemporaryPassword')} hint={t(locale, 'fieldPasswordHint')}>
          <input
            className="os-input"
            name="password"
            type="password"
            dir="ltr"
            minLength={10}
            required
            autoComplete="new-password"
          />
        </Field>
      </div>
      <div className="os-cluster os-cluster--end">
        <Button type="submit">{t(locale, 'createAdmin')}</Button>
      </div>
      <ConfirmDialog
        open={draft != null}
        title={t(locale, 'confirmCreateAdminTitle')}
        text={
          draft ? (
            <>
              <p>{t(locale, 'confirmCreateAdminText')}</p>
              <dl className="os-kv">
                <dt>{t(locale, 'email')}</dt>
                <dd className="os-ltr">{draft.email}</dd>
                {draft.displayName ? (
                  <>
                    <dt>{t(locale, 'fieldDisplayName')}</dt>
                    <dd>{draft.displayName}</dd>
                  </>
                ) : null}
                <dt>{t(locale, 'colRole')}</dt>
                <dd>{t(locale, 'roleAdmin')}</dd>
              </dl>
            </>
          ) : null
        }
        confirmLabel={t(locale, 'createAdmin')}
        cancelLabel={t(locale, 'cancel')}
        pending={pending}
        onConfirm={onConfirm}
        onCancel={() => setDraft(null)}
      />
    </form>
  )
}
