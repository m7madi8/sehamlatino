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
      <aside className="os-login__brand" aria-hidden>
        <Image src="/brand/seham-logo-champagne.png" alt="" width={90} height={56} priority />
        <div className="os-login__brand-copy">
          <h2>{t(locale, 'loginBrandTitle')}</h2>
          <p>{t(locale, 'loginBrandText')}</p>
        </div>
        <p className="os-login__brand-foot">{t(locale, 'loginProduct')}</p>
      </aside>

      <main className="os-login__main">
        <div className="os-login__locale">
          <LocaleSwitch locale={locale} />
        </div>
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
          <p className="os-login__lead">{t(locale, 'loginSubtitle')}</p>
          <LoginForm locale={locale} />
          <p className="os-login__foot">{t(locale, 'loginFoot')}</p>
        </div>
      </main>
    </div>
  )
}
