import { MessageCircle } from 'lucide-react'
import Link from 'next/link'
import type { Payload, Where } from 'payload'

import { PendingRequestRowActions } from '@/academy-os/components/PendingRequestRowActions'
import { DataTable } from '@/academy-os/components/ui/DataTable'
import { EmptyState } from '@/academy-os/components/ui/EmptyState'
import { countActive, FilterBar, SelectFilter } from '@/academy-os/components/ui/FilterBar'
import { Pagination } from '@/academy-os/components/ui/Pagination'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t, type OsLocale } from '@/academy-os/i18n/messages'
import { plrNextActionKey } from '@/academy-os/lib/plr-next-action'
import { formatDateTime } from '@/academy-os/lib/format'
import { parsePageParam } from '@/academy-os/lib/pagination'
import { SERVICE_KINDS, servicesHref, type ServiceKind } from '@/academy-os/lib/os-routes'
import { classifyServiceKind } from '@/academy-os/lib/service-kind'
import { statusOptions } from '@/academy-os/lib/status-labels'
import { PRIVATE_LESSON_OFFERINGS_COLLECTION, PRIVATE_LESSON_REQUESTS_COLLECTION } from '@/lib/constants'
import {
  isPrivateLessonReviewPending,
  PRIVATE_LESSON_REQUEST_STATUSES,
  type PrivateLessonRequestStatus,
} from '@/lib/private-lesson-constants'

const LIMIT = 25

const KIND_LABEL: Record<ServiceKind, 'serviceKindLifeCoaching' | 'serviceKindInPerson' | 'serviceKindPrivateCouple' | 'serviceKindOnline'> =
  {
    life_coaching: 'serviceKindLifeCoaching',
    in_person: 'serviceKindInPerson',
    private_couple: 'serviceKindPrivateCouple',
    online: 'serviceKindOnline',
  }

type Props = {
  payload: Payload
  locale: OsLocale
  sp: { page?: string; status?: string; q?: string; kind?: string }
}

export async function ServicesRequestsTable({ payload, locale, sp }: Props) {
  const page = parsePageParam(sp.page)
  const intl = intlLocale(locale)
  const q = sp.q?.trim() ?? ''
  const status =
    sp.status && (PRIVATE_LESSON_REQUEST_STATUSES as readonly string[]).includes(sp.status) ? sp.status : undefined
  const kind = sp.kind && (SERVICE_KINDS as readonly string[]).includes(sp.kind) ? (sp.kind as ServiceKind) : undefined

  const where: Where = {}
  if (status) where.status = { equals: status }
  if (q) {
    where.or = [
      { fullName: { contains: q } },
      { email: { contains: q } },
      { whatsappE164: { contains: q.replace(/\D/g, '') || q } },
      { requestReference: { contains: q } },
    ]
  }

  if (kind) {
    const offerings = await payload.find({
      collection: PRIVATE_LESSON_OFFERINGS_COLLECTION,
      limit: 200,
      depth: 0,
      locale,
      overrideAccess: true,
    })
    const ids = offerings.docs
      .filter((offering) => classifyServiceKind(offering.slug, offering.title) === kind)
      .map((offering) => offering.id)
    where.offering = ids.length > 0 ? { in: ids } : { equals: -1 }
  }

  const result = await payload.find({
    collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
    where,
    limit: LIMIT,
    page,
    sort: '-createdAt',
    depth: 0,
    overrideAccess: true,
  })

  type Row = (typeof result.docs)[number]
  const activeFilters = countActive([q, status, kind])
  const clearHref = servicesHref()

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
          id="svc-kind"
          name="kind"
          label={t(locale, 'serviceKind')}
          value={kind}
          allLabel={t(locale, 'serviceKindAll')}
          options={SERVICE_KINDS.map((value) => ({ value, label: t(locale, KIND_LABEL[value]) }))}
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
              key: 'kind',
              header: t(locale, 'serviceKind'),
              render: (r) =>
                t(locale, KIND_LABEL[classifyServiceKind(r.offeringSnapshot?.slug, r.offeringSnapshot?.title)]),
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
              render: (r) => r.offeringSnapshot?.title ?? '—',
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
        basePath="/os/services"
        query={{ q: q || undefined, status, kind }}
      />
    </div>
  )
}
