import { redirect } from 'next/navigation'

import { studentsHref } from '@/academy-os/lib/os-routes'

type SearchParams = Promise<{ page?: string; status?: string; source?: string; student?: string }>

export default async function EnrollmentsRedirect({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  redirect(studentsHref('access', { page: sp.page, status: sp.status, source: sp.source, student: sp.student }))
}
