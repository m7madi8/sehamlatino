import { redirect } from 'next/navigation'

/** Integrations merged into Settings — preserve deep links. */
export default function IntegrationsRedirectPage() {
  redirect('/os/settings?section=integrations')
}