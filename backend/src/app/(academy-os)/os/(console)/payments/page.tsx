import { redirect } from 'next/navigation'

import { ordersHref } from '@/academy-os/lib/os-routes'

type SearchParams = Promise<{ page?: string; verification?: string; status?: string; q?: string; tab?: string }>

export default async function PaymentsRedirect({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  redirect(ordersHref('payments', { page: sp.page, verification: sp.verification, status: sp.status, q: sp.q }))
}
