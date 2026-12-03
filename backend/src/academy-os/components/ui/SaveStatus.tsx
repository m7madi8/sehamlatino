import { t, type OsLocale } from '@/academy-os/i18n/messages'

export type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error'

const KEY = {
  idle: 'noChanges',
  dirty: 'unsavedChanges',
  saving: 'saving',
  saved: 'saved',
  error: 'saveFailed',
} as const

export function SaveStatus({ state, locale }: { state: SaveState; locale: OsLocale }) {
  return (
    <span className={`os-save-status os-save-status--${state}`} role="status" aria-live="polite">
      <span className="os-save-status__dot" aria-hidden />
      {t(locale, KEY[state])}
    </span>
  )
}
