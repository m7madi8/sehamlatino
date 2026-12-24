import { redirect } from 'next/navigation'

import { ordersHref } from '@/academy-os/lib/os-routes'

type SearchParams = Promise<{ page?: string; status?: string }>

export default async function RefundsRedirect({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  redirect(ordersHref('refunds', { page: sp.page, status: sp.status }))
}
