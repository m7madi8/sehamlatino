import { requireAdminSession } from '@/academy-os/auth/session'
import { DashboardHome } from '@/academy-os/components/dashboard/DashboardHome'
import { loadOverviewMetrics } from '@/academy-os/lib/dashboard-metrics'

export default async function AcademyOsOverviewPage() {
  const { payload, user, locale } = await requireAdminSession()
  const metrics = await loadOverviewMetrics(payload)

  return <DashboardHome locale={locale} metrics={metrics} displayName={user.displayName} />
}