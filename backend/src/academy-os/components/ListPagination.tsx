import Link from 'next/link'

type Props = {
  basePath: string
  page: number
  totalPages: number
  query?: Record<string, string | undefined>
}

function qs(query: Record<string, string | undefined>, page: number): string {
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(query)) {
    if (v) sp.set(k, v)
  }
  if (page > 1) sp.set('page', String(page))
  const s = sp.toString()
  return s ? `?${s}` : ''
}

export function ListPagination({ basePath, page, totalPages, query = {} }: Props) {
  if (totalPages <= 1) return null
  return (
    <nav className="aos-actions" aria-label="Pagination">
      {page > 1 ? (
        <Link className="aos-btn aos-btn--ghost aos-btn--sm" href={`${basePath}${qs(query, page - 1)}`}>
          ←
        </Link>
      ) : null}
      <span style={{ fontSize: '0.85rem', color: 'var(--aos-muted)' }}>
        {page} / {totalPages}
      </span>
      {page < totalPages ? (
        <Link className="aos-btn aos-btn--ghost aos-btn--sm" href={`${basePath}${qs(query, page + 1)}`}>
          →
        </Link>
      ) : null}
    </nav>
  )
}