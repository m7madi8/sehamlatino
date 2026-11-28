import type { CatalogLocale } from '@/lib/catalog-dto'

export function parseCatalogLocale(request: Request): CatalogLocale {
  const url = new URL(request.url)
  const qp = url.searchParams.get('locale')?.toLowerCase()
  if (qp === 'en' || qp === 'ar') return qp
  const accept = request.headers.get('accept-language')?.toLowerCase() ?? ''
  if (accept.startsWith('en')) return 'en'
  return 'ar'
}