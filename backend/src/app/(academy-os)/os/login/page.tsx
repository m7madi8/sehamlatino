import { redirect } from 'next/navigation'

import { getAdminSession, getOsLocale } from '@/academy-os/auth/session'
import { LoginForm } from '@/academy-os/components/LoginForm'
import { LocaleSwitch } from '@/academy-os/components/shell/LocaleSwitch'
import { t } from '@/academy-os/i18n/messages'

export const metadata = { title: 'Sign in' }

export default async function AcademyOsLoginPage() {
  const { user } = await getAdminSession()
  if (user) redirect('/os')

  const locale = await getOsLocale()

  return (
    <div className="os-login">
      <div className="os-login__locale">
        <LocaleSwitch locale={locale} />
      </div>
      <main className="os-login__main">
        <div className="os-login__card">
          <div className="os-login__brand">
            <span className="os-login__logo" role="img" aria-label="Seham Latino" />
            <p className="os-login__kicker">{t(locale, 'loginProduct')}</p>
            <h1 className="os-login__title">{t(locale, 'loginTitle')}</h1>
          </div>
          <LoginForm locale={locale} />
        </div>
      </main>
    </div>
  )
}
