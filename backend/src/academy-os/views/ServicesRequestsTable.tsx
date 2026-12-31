import { MessageCircle } from 'lucide-react'
import Link from 'next/link'
import type { Payload } from 'payload'

import { PendingRequestRowActions } from '@/academy-os/components/PendingRequestRowActions'
import { DataTable } from '@/academy-os/components/ui/DataTable'
import { EmptyState } from '@/academy-os/components/ui/EmptyState'
import { countActive, FilterBar, SelectFilter } from '@/academy-os/components/ui/FilterBar'
import { Pagination } from '@/academy-os/components/ui/Pagination'
import { EnumBadge, StatusBadge } from '@/academy-os/components/ui/StatusBadge'
import { WhatsAppContact } from '@/academy-os/components/ui/WhatsAppContact'
import { intlLocale, t, tf, type OsLocale } from '@/academy-os/i18n/messages'
import { plrNextActionKey } from '@/academy-os/lib/plr-next-action'
import { formatDateTime } from '@/academy-os/lib/format'
import { parsePageParam } from '@/academy-os/lib/pagination'
import { servicesHref } from '@/academy-os/lib/os-routes'
import {
  classifyServiceCategory,
  fetchAllServiceRequestPages,
  filterAndPaginateServiceRequests,
  SERVICE_CATEGORIES,
  SERVICE_CATEGORY_LABELS,
  type ServiceCategory,
} from '@/academy-os/lib/service-category'
import { statusOptions } from '@/academy-os/lib/status-labels'
import { PRIVATE_LESSON_OFFERINGS_COLLECTION, PRIVATE_LESSON_REQUESTS_COLLECTION } from '@/lib/constants'
import {
  isPrivateLessonReviewPending,
  PRIVATE_LESSON_REQUEST_STATUSES,
  type PrivateLessonRequestStatus,
} from '@/lib/private-lesson-constants'

const LIMIT = 25
const PAGE_SIZE = 250

type Props = {
  payload: Payload
  locale: OsLocale
  sp: { page?: string; status?: string; q?: string; category?: string; kind?: string }
}

function categoryParam(sp: Props['sp']): ServiceCategory | undefined {
  const category = sp.category
  if (category && (SERVICE_CATEGORIES as readonly string[]).includes(category)) return category as ServiceCategory
  const legacy: Record<string, ServiceCategory> = {
    life_coaching: 'personal_development',
    in_person: 'in_person_group',
    private_couple: 'couples_dance',
    online: 'online',
  }
  return sp.kind ? legacy[sp.kind] : undefined
}

export async function ServicesRequestsTable({ payload, locale, sp }: Props) {
  const page = parsePageParam(sp.page)
  const intl = intlLocale(locale)
  const q = sp.q?.trim() ?? ''
  const status =
    sp.status && (PRIVATE_LESSON_REQUEST_STATUSES as readonly string[]).includes(sp.status) ? sp.status : undefined
  const category = categoryParam(sp)

  const rows = await fetchAllServiceRequestPages((requestedPage) =>
    payload.find({
      collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
      limit: PAGE_SIZE,
      page: requestedPage,
      sort: '-createdAt',
      depth: 0,
      overrideAccess: true,
    }),
  )
  const offeringRows = await payload.find({
    collection: PRIVATE_LESSON_OFFERINGS_COLLECTION,
    limit: 500,
    depth: 0,
    locale,
    overrideAccess: true,
  })
  const offeringsById = new Map(offeringRows.docs.map((offering) => [Number(offering.id), offering]))
  type Row = (typeof rows)[number]
  const classify = (row: Row) => {
    const snapshot = row.offeringSnapshot as { slug?: string | null; title?: string | null } | null
    const relation =
      typeof row.offering === 'object' && row.offering
        ? row.offering
        : offeringsById.get(Number(row.offering))
    return classifyServiceCategory({
      serviceKind: 'private_lesson_offering',
      serviceSlug: snapshot?.slug ?? relation?.slug,
      serviceTitle: snapshot?.title ?? relation?.title,
      packageIdentifier: snapshot?.slug ?? relation?.slug,
      packageTitle: snapshot?.title ?? relation?.title,
      notes: row.customerNotes,
    })
  }
  const result = filterAndPaginateServiceRequests(
    rows,
    {
      category,
      status,
      query: q,
      page,
      limit: LIMIT,
      searchText: (row) => String((row.offeringSnapshot as { title?: string } | null)?.title ?? ''),
    },
    classify,
  )

  const activeFilters = countActive([q, status, category])
  const clearHref = servicesHref()
  const selectedCategory = category ?? 'other'

  return (
    <div className="os-stack">
      <FilterBar
        locale={locale}
        action="/os/services"
        label={t(locale, 'navServices')}
        activeCount={activeFilters}
        hasRecords
      >
        <div className="os-field os-field--grow">
          <label className="os-field__label" htmlFor="plr-q">
            {t(locale, 'privateLessonsSearchLabel')}
          </label>
          <input
            id="plr-q"
            name="q"
            type="search"
            className="os-input"
            defaultValue={q}
            placeholder={t(locale, 'privateLessonsSearchPlaceholder')}
            autoComplete="off"
          />
        </div>
        <SelectFilter
          id="service-category"
          name="category"
          label={t(locale, 'serviceCategory')}
          value={category}
          allLabel={t(locale, 'serviceCategoryAll')}
          options={SERVICE_CATEGORIES.map((value) => ({
            value,
            label: t(locale, SERVICE_CATEGORY_LABELS[value]),
          }))}
        />
        <SelectFilter
          id="plr-status"
          name="status"
          label={t(locale, 'fieldOrderStatus')}
          value={status}
          allLabel={t(locale, 'allStatuses')}
          options={statusOptions('privateLessonRequestStatus', locale)}
        />
      </FilterBar>

      <div className="os-cluster" role="status" aria-live="polite">
        <StatusBadge>{category ? t(locale, SERVICE_CATEGORY_LABELS[selectedCategory]) : t(locale, 'serviceCategoryAll')}</StatusBadge>
        <span className="os-muted">{tf(locale, 'serviceCategoryRequestCount', { n: result.totalDocs })}</span>
      </div>

      {result.docs.length === 0 ? (
        activeFilters > 0 ? (
          <EmptyState
            title={t(locale, 'noResultsTitle')}
            text={t(locale, 'noResultsText')}
            action={{ href: clearHref, label: t(locale, 'clearFilters') }}
          />
        ) : (
          <EmptyState
            icon={MessageCircle}
            title={t(locale, 'privateLessonsEmptyTitle')}
            text={t(locale, 'privateLessonsEmptyText')}
          />
        )
      ) : (
        <DataTable<Row>
          caption={t(locale, 'navServices')}
          rows={result.docs}
          rowKey={(r) => r.id}
          columns={[
            {
              key: 'ref',
              header: t(locale, 'plrReference'),
              primary: true,
              render: (r) => <span className="os-table__primary os-mono">{r.requestReference}</span>,
            },
            {
              key: 'customer',
              header: t(locale, 'colCustomer'),
              render: (r) => (
                <span>
                  <span>{r.fullName}</span>
                  <span className="os-table__sub os-ltr">{r.email}</span>
                </span>
              ),
            },
            {
              key: 'whatsapp',
              header: t(locale, 'plrWhatsApp'),
              render: (r) => <WhatsAppContact locale={locale} e164={r.whatsappE164} layout="table" />,
            },
            {
              key: 'category',
              header: t(locale, 'serviceCategory'),
              render: (r) => <StatusBadge>{t(locale, SERVICE_CATEGORY_LABELS[classify(r)])}</StatusBadge>,
            },
            {
              key: 'status',
              header: t(locale, 'fieldOrderStatus'),
              render: (r) => <EnumBadge domain="privateLessonRequestStatus" value={r.status} locale={locale} />,
            },
            {
              key: 'next',
              header: t(locale, 'colActions'),
              actions: true,
              render: (r) => {
                const next = plrNextActionKey(r.status)
                return (
                  <PendingRequestRowActions
                    locale={locale}
                    kind="private_lesson"
                    requestId={r.id}
                    detailsHref={`/os/private-lessons/${r.id}`}
                    canDelete={isPrivateLessonReviewPending(r.status as PrivateLessonRequestStatus)}
                    whatsappE164={r.whatsappE164}
                  >
                    {next ? (
                      <Link href={`/os/private-lessons/${r.id}`} className="os-queue__action">
                        {t(locale, next)}
                      </Link>
                    ) : null}
                  </PendingRequestRowActions>
                )
              },
            },
            {
              key: 'offering',
              header: t(locale, 'plrOffering'),
              render: (r) => {
                const relation = typeof r.offering === 'object' && r.offering ? r.offering : null
                return r.offeringSnapshot?.title ?? relation?.title ?? offeringsById.get(Number(r.offering))?.title ?? '—'
              },
            },
            {
              key: 'created',
              header: t(locale, 'orderCreatedAt'),
              render: (r) => <time dateTime={r.createdAt}>{formatDateTime(r.createdAt, intl)}</time>,
            },
          ]}
        />
      )}

      <Pagination
        locale={locale}
        page={page}
        totalPages={result.totalPages}
        totalDocs={result.totalDocs}
        basePath="/os/services"
        query={{ q: q || undefined, status, category }}
      />
    </div>
  )
}
