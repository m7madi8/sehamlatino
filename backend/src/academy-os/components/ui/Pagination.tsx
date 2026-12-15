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

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function Pagination({ locale, basePath, page, totalPages, totalDocs, query = {} }: Props) {
  if (totalPages <= 1) {
    return totalDocs ? (
      <p className="os-pagination os-pagination--count" aria-live="polite">
        {tf(locale, 'recordsCount', { n: totalDocs })}
      </p>
    ) : null
  }
  const PrevIcon = locale === 'ar' ? ChevronRight : ChevronLeft
  const NextIcon = locale === 'ar' ? ChevronLeft : ChevronRight
  const hasPrev = page > 1
  const hasNext = page < totalPages
  const status = `${pad2(page)} / ${pad2(totalPages)}`

  return (
    <nav className="os-pagination" aria-label={t(locale, 'paginationLabel')}>
      {hasPrev ? (
        <Link
          className="os-page-btn"
          href={href(basePath, query, page - 1)}
          prefetch
          rel="prev"
          aria-label={t(locale, 'pagePrevious')}
        >
          <PrevIcon size={16} aria-hidden />
        </Link>
      ) : (
        <span className="os-page-btn" aria-disabled="true" aria-label={t(locale, 'pagePrevious')}>
          <PrevIcon size={16} aria-hidden />
        </span>
      )}
      <span className="os-pagination__status" aria-live="polite">
        {status}
        {totalDocs ? <span className="os-visually-hidden"> · {tf(locale, 'recordsCount', { n: totalDocs })}</span> : null}
      </span>
      {hasNext ? (
        <Link
          className="os-page-btn"
          href={href(basePath, query, page + 1)}
          prefetch
          rel="next"
          aria-label={t(locale, 'pageNext')}
        >
          <NextIcon size={16} aria-hidden />
        </Link>
      ) : (
        <span className="os-page-btn" aria-disabled="true" aria-label={t(locale, 'pageNext')}>
          <NextIcon size={16} aria-hidden />
        </span>
      )}
    </nav>
  )
}
