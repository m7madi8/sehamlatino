import { LocaleSwitcher } from '@/academy-os/components/LocaleSwitcher'
import { LogoutButton } from '@/academy-os/components/LogoutButton'
import { SidebarToggle } from '@/academy-os/components/SidebarToggle'
import { t, type OsLocale } from '@/academy-os/i18n/messages'

type Props = {
  locale: OsLocale
  userEmail: string
}

export function Topbar({ locale, userEmail }: Props) {
  return (
    <header className="aos-topbar">
      <SidebarToggle label={t(locale, 'navOverview')} />
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '0.82rem', color: 'var(--aos-muted)' }}>{userEmail}</span>
        <LocaleSwitcher locale={locale} />
        <LogoutButton locale={locale} />
      </div>
    </header>
  )
}