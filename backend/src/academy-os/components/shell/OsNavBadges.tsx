import { OsBadgeSync } from '@/academy-os/components/shell/OsNav'
import { loadNavBadgesCached } from '@/academy-os/lib/dashboard-metrics'

export async function OsNavBadges() {
  const badges = await loadNavBadgesCached()
  return <OsBadgeSync badges={badges} />
}
