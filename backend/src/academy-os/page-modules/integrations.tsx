import { redirect } from 'next/navigation'

import { settingsHref } from '@/academy-os/lib/os-routes'

export default function IntegrationsRedirect() {
  redirect(settingsHref('integrations'))
}
