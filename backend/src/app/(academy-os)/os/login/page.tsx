import Image from 'next/image'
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
          <Image
            className="os-login__mobile-logo"
            src="/brand/seham-logo-ink.png"
            alt="Seham Latino Academy"
            width={71}
            height={44}
            priority
          />
          <p className="os-login__kicker">{t(locale, 'loginProduct')}</p>
          <h1 className="os-login__title">{t(locale, 'loginTitle')}</h1>
          <LoginForm locale={locale} />
        </div>
      </main>
    </div>
  )
}
