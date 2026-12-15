import { resolveAdminFromRequest } from '@/lib/admin-request'
import { getPayloadInstance } from '@/lib/payload-proxy'
import {
  buildFinancialReportCsv,
  summarizeFinancialBucketsByCurrency,
  summarizeVerifiedRevenueByCurrency,
  type FinancialPeriodFilters,
} from '@/services/financial-reporting'

function parseFilters(url: URL): FinancialPeriodFilters {
  const fromRaw = url.searchParams.get('from')
  const toRaw = url.searchParams.get('to')
  const filters: FinancialPeriodFilters = {}
  if (fromRaw) {
    const d = new Date(fromRaw)
    if (!Number.isNaN(d.getTime())) filters.from = d
  }
  if (toRaw) {
    const d = new Date(toRaw)
    if (!Number.isNaN(d.getTime())) filters.to = d
  }
  return filters
}

export async function GET(request: Request) {
  const payload = await getPayloadInstance()
  const admin = await resolveAdminFromRequest(payload, request)
  if (!admin) return new Response('Forbidden', { status: 403 })

  const filters = parseFilters(new URL(request.url))
  const [revenue, buckets] = await Promise.all([
    summarizeVerifiedRevenueByCurrency(payload, filters),
    summarizeFinancialBucketsByCurrency(payload, filters),
  ])
  const csv = buildFinancialReportCsv(revenue, buckets)

  return new Response(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="seham-revenue-report.csv"',
      'Cache-Control': 'no-store',
    },
  })
}