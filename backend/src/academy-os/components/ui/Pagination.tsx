import { ChevronLeft, ChevronRight } from 'lucide-react'
import Link from 'next/link'

import { t, tf, type OsLocale } from '@/academy-os/i18n/messages'

type Props = {
  locale: OsLocale
  basePath: string
  page: number
  totalPages: number
  totalDocs?: number
  query?: Record<string, string | undefined>
}

function href(basePath: string, query: Record<string, string | undefined>, page: number): string {
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(query)) {
    if (v) sp.set(k, v)
  }
  if (page > 1) sp.set('page', String(page))
  const s = sp.toString()
  return s ? `${basePath}?${s}` : basePath
}

export function Pagination({ locale, basePath, page, totalPages, totalDocs, query = {} }: Props) {
  if (totalPages <= 1) {
    return totalDocs ? (
      <p className="os-pagination" aria-live="polite">
        {tf(locale, 'recordsCount', { n: totalDocs })}
      </p>
    ) : null
  }
  const PrevIcon = locale === 'ar' ? ChevronRight : ChevronLeft
  const NextIcon = locale === 'ar' ? ChevronLeft : ChevronRight
  const hasPrev = page > 1
  const hasNext = page < totalPages

  return (
    <nav className="os-pagination" aria-label={t(locale, 'paginationLabel')}>
      <span>
        {tf(locale, 'pageOf', { page, total: totalPages })}
        {totalDocs ? ` · ${tf(locale, 'recordsCount', { n: totalDocs })}` : ''}
      </span>
      <div className="os-pagination__links">
        {hasPrev ? (
          <Link className="os-btn os-btn--secondary os-btn--sm" href={href(basePath, query, page - 1)} rel="prev">
            <PrevIcon size={16} aria-hidden />
            {t(locale, 'pagePrevious')}
          </Link>
        ) : (
          <span className="os-btn os-btn--secondary os-btn--sm" aria-disabled="true">
            <PrevIcon size={16} aria-hidden />
            {t(locale, 'pagePrevious')}
          </span>
        )}
        {hasNext ? (
          <Link className="os-btn os-btn--secondary os-btn--sm" href={href(basePath, query, page + 1)} rel="next">
            {t(locale, 'pageNext')}
            <NextIcon size={16} aria-hidden />
          </Link>
        ) : (
          <span className="os-btn os-btn--secondary os-btn--sm" aria-disabled="true">
            {t(locale, 'pageNext')}
            <NextIcon size={16} aria-hidden />
          </span>
        )}
      </div>
    </nav>
  )
}
