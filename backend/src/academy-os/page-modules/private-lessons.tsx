import { redirect } from 'next/navigation'

import { servicesHref } from '@/academy-os/lib/os-routes'

type SearchParams = Promise<{ page?: string; status?: string; q?: string; kind?: string }>

export default async function PrivateLessonsRedirect({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  redirect(servicesHref({ page: sp.page, status: sp.status, q: sp.q, kind: sp.kind }))
}
