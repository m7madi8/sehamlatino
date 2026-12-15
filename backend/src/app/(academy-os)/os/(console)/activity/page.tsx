import { redirect } from 'next/navigation'

import { adminsHref } from '@/academy-os/lib/os-routes'

type SearchParams = Promise<{ page?: string; subject?: string }>

export default async function ActivityRedirect({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  redirect(adminsHref('activity', { page: sp.page, subject: sp.subject }))
}
