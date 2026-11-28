import { redirect } from 'next/navigation'

import { LoginForm } from '@/academy-os/components/LoginForm'
import { getAdminSession, getOsLocale } from '@/academy-os/auth/session'

export default async function AcademyOsLoginPage() {
  const { user } = await getAdminSession()
  if (user) redirect('/os')

  const locale = await getOsLocale()

  return (
    <div className="aos-login aos-login--branded">
      <LoginForm locale={locale} />
    </div>
  )
}