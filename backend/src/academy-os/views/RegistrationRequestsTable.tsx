import type { Payload } from 'payload'

import { PendingRequestRowActions } from '@/academy-os/components/PendingRequestRowActions'
import { DataTable } from '@/academy-os/components/ui/DataTable'
import { WhatsAppContact } from '@/academy-os/components/ui/WhatsAppContact'
import { EmptyState } from '@/academy-os/components/ui/EmptyState'
import { countActive, FilterBar, SelectFilter } from '@/academy-os/components/ui/FilterBar'
import { Pagination } from '@/academy-os/components/ui/Pagination'
import { EnumBadge, StatusBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t, tf, type OsLocale } from '@/academy-os/i18n/messages'
import { formatDateTime } from '@/academy-os/lib/format'
import { parsePageParam } from '@/academy-os/lib/pagination'
import {
  classifyServiceCategory,
  fetchAllServiceRequestPages,
  filterAndPaginateServiceRequests,
  SERVICE_CATEGORIES,
  SERVICE_CATEGORY_LABELS,
  type ServiceCategory,
} from '@/academy-os/lib/service-category'
import { statusOptions } from '@/academy-os/lib/status-labels'
import {
  PRIVATE_LESSON_OFFERINGS_COLLECTION,
  REGISTRATION_REQUESTS_COLLECTION,
  SERVICE_OFFERINGS_COLLECTION,
} from '@/lib/constants'
import { isRegistrationReviewPending, REGISTRATION_REQUEST_STATUSES } from '@/lib/registration-constants'
import { parseSelectedPackageFromNotes } from '@/lib/registration-email-payload'

const PAGE_SIZE = 250
const LIMIT = 25

type Props = {
  payload: Payload
  locale: OsLocale
  sp: { page?: string; status?: string; q?: string; category?: string }
}

function parseCategory(value?: string): ServiceCategory | undefined {
  return value && (SERVICE_CATEGORIES as readonly string[]).includes(value)
    ? (value as ServiceCategory)
    : undefined
}

export async function RegistrationRequestsTable({ payload, locale, sp }: Props) {
  const page = parsePageParam(sp.page)
  const intl = intlLocale(locale)
  const q = sp.q?.trim() ?? ''
  const status =
    sp.status && (REGISTRATION_REQUEST_STATUSES as readonly string[]).includes(sp.status) ? sp.status : undefined
  const category = parseCategory(sp.category)

  const rows = await fetchAllServiceRequestPages((requestedPage) =>
    payload.find({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      limit: PAGE_SIZE,
      page: requestedPage,
      sort: '-createdAt',
      depth: 1,
      overrideAccess: true,
    }),
  )
  const [privateOfferings, studioOfferings] = await Promise.all([
    payload.find({ collection: PRIVATE_LESSON_OFFERINGS_COLLECTION, limit: 500, depth: 0, locale, overrideAccess: true }),
    payload.find({ collection: SERVICE_OFFERINGS_COLLECTION, limit: 500, depth: 0, locale, overrideAccess: true }),
  ])
  const privateById = new Map(privateOfferings.docs.map((offering) => [Number(offering.id), offering]))
  const studioById = new Map(studioOfferings.docs.map((offering) => [Number(offering.id), offering]))
  type Row = (typeof rows)[number]

  const relatedOfferingFor = (row: Row) => {
    const relation = row.serviceKind === 'private_lesson_offering' ? row.privateLessonOffering : row.studioOffering
    if (relation && typeof relation === 'object') return relation
    const id = Number(relation)
    return row.serviceKind === 'private_lesson_offering' ? privateById.get(id) : studioById.get(id)
  }

  const categoryOf = (row: Row) => {
    const snapshot = row.serviceSnapshot as {
      slug?: string | null
      title?: string | null
      selectedPackageSlug?: string | null
      packageSelectionKey?: string | null
    } | null
    const offering = relatedOfferingFor(row)
    const selectedPackage =
      snapshot?.packageSelectionKey ??
      snapshot?.selectedPackageSlug ??
      parseSelectedPackageFromNotes(row.customerNotes).packageSlug
    const packageLabel = parseSelectedPackageFromNotes(row.customerNotes).packageLabel
    const offeringKind = (offering as { kind?: string } | undefined)?.kind
    return classifyServiceCategory({
      serviceKind: row.serviceKind,
      serviceSlug: snapshot?.slug ?? offering?.slug,
      serviceTitle: snapshot?.title ?? offering?.title,
      offeringKind,
      packageIdentifier: selectedPackage,
      packageTitle: packageLabel,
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
      searchText: (row) => {
        const snapshot = row.serviceSnapshot as { title?: string } | null
        const packageLabel = parseSelectedPackageFromNotes(row.customerNotes).packageLabel
        return `${snapshot?.title ?? ''} ${packageLabel ?? ''}`
      },
    },
    categoryOf,
  )

  const activeFilters = countActive([q, status, category])
  const clearHref = '/os/registration-requests'

  return (
    <div className="os-stack">
      <FilterBar
        locale={locale}
        action="/os/registration-requests"
        label={t(locale, 'navRegistrationRequests')}
        activeCount={activeFilters}
        hasRecords={rows.length > 0 || activeFilters > 0}
      >
        <div className="os-field os-field--grow">
          <label className="os-field__label" htmlFor="reg-q">
            {t(locale, 'privateLessonsSearchLabel')}
          </label>
          <input
            id="reg-q"
            name="q"
            type="search"
            className="os-input"
            defaultValue={q}
            placeholder={t(locale, 'privateLessonsSearchPlaceholder')}
            autoComplete="off"
          />
        </div>
        <SelectFilter
          id="reg-category"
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
          id="reg-status"
          name="status"
          label={t(locale, 'fieldOrderStatus')}
          value={status}
          allLabel={t(locale, 'allStatuses')}
          options={statusOptions('registrationRequestStatus', locale)}
        />
      </FilterBar>

      <div className="os-cluster" role="status" aria-live="polite">
        <StatusBadge>
          {category ? t(locale, SERVICE_CATEGORY_LABELS[category]) : t(locale, 'serviceCategoryAll')}
        </StatusBadge>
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
          <EmptyState title={t(locale, 'regEmptyTitle')} text={t(locale, 'regEmptyLead')} />
        )
      ) : (
        <>
          <DataTable<Row>
            caption={t(locale, 'navRegistrationRequests')}
            columns={[
              {
                key: 'requestReference',
                header: t(locale, 'regColReference'),
                primary: true,
                render: (row) => <span className="os-table__primary os-mono">{row.requestReference}</span>,
              },
              { key: 'fullName', header: t(locale, 'regColName'), render: (row) => row.fullName },
              {
                key: 'phone',
                header: t(locale, 'regColPhone'),
                render: (row) => <WhatsAppContact locale={locale} e164={row.whatsappE164} layout="table" />,
              },
              { key: 'location', header: t(locale, 'regColLocation'), render: (row) => row.location },
              {
                key: 'serviceCategory',
                header: t(locale, 'serviceCategory'),
                render: (row) => <StatusBadge>{t(locale, SERVICE_CATEGORY_LABELS[categoryOf(row)])}</StatusBadge>,
              },
              {
                key: 'service',
                header: t(locale, 'regColService'),
                render: (row) => {
                  const snap = row.serviceSnapshot as { title?: string } | null
                  const packageLabel = parseSelectedPackageFromNotes(row.customerNotes).packageLabel
                  return (
                    <span>
                      <span>{snap?.title ?? row.serviceKind}</span>
                      {packageLabel ? <span className="os-table__sub">{packageLabel}</span> : null}
                    </span>
                  )
                },
              },
              {
                key: 'status',
                header: t(locale, 'regColStatus'),
                render: (row) => <EnumBadge domain="registrationRequestStatus" value={row.status} locale={locale} />,
              },
              {
                key: 'createdAt',
                header: t(locale, 'regColDate'),
                render: (row) => formatDateTime(row.createdAt, intl),
              },
              {
                key: 'actions',
                header: t(locale, 'colActions'),
                actions: true,
                render: (row) => (
                  <PendingRequestRowActions
                    locale={locale}
                    kind="registration"
                    requestId={row.id}
                    detailsHref={`/os/registration-requests/${row.id}`}
                    canDelete={isRegistrationReviewPending(row.status)}
                    whatsappE164={row.whatsappE164}
                  />
                ),
              },
            ]}
            rows={result.docs}
            rowKey={(row) => String(row.id)}
          />
          <Pagination
            locale={locale}
            basePath="/os/registration-requests"
            page={page}
            totalPages={result.totalPages}
            totalDocs={result.totalDocs}
            query={{ status, q: q || undefined, category }}
          />
        </>
      )}
    </div>
  )
}
