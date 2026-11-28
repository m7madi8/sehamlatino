import { OsShell } from '@/academy-os/components/shell/OsShell'
import type { OsLocale } from '@/academy-os/i18n/messages'

type Props = {
  locale: OsLocale
  displayName: string
  userEmail: string
  children: React.ReactNode
}

/** @deprecated activePath is resolved inside OsShell via pathname */
export function AdminShell({ locale, displayName, userEmail, children }: Props) {
  return (
    <OsShell locale={locale} displayName={displayName} email={userEmail}>
      {children}
    </OsShell>
  )
}