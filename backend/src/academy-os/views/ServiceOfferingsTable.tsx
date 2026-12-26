import Link from 'next/link'
import type { Payload } from 'payload'

import { DataTable } from '@/academy-os/components/ui/DataTable'
import { EmptyState } from '@/academy-os/components/ui/EmptyState'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { StatusBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t, type OsLocale } from '@/academy-os/i18n/messages'
import { formatDateTime } from '@/academy-os/lib/format'
import {
  classifyServiceCategory,
  SERVICE_CATEGORY_LABELS,
  SERVICE_OFFERING_KIND_LABELS,
} from '@/academy-os/lib/service-category'
import { SERVICE_OFFERINGS_COLLECTION } from '@/lib/constants'

type Props = {
  payload: Payload
  locale: OsLocale
}

export async function ServiceOfferingsTable({ payload, locale }: Props) {
  const rows = await payload.find({
    collection: SERVICE_OFFERINGS_COLLECTION,
    sort: 'sortOrder',
    limit: 100,
    locale: locale === 'en' ? 'en' : 'ar',
    fallbackLocale: 'ar',
    overrideAccess: true,
  })

  const intl = intlLocale(locale)

  const columns = [
    {
      key: 'slug',
      header: t(locale, 'fieldSlug'),
      render: (row: (typeof rows.docs)[number]) => <span className="os-mono">{row.slug}</span>,
    },
    {
      key: 'title',
      header: t(locale, 'fieldTitle'),
      render: (row: (typeof rows.docs)[number]) => row.title,
    },
    {
      key: 'kind',
      header: t(locale, 'fieldKind'),
      render: (row: (typeof rows.docs)[number]) => (
        <span>
          <StatusBadge>
            {t(locale, SERVICE_CATEGORY_LABELS[classifyServiceCategory({
              serviceKind: 'studio_offering',
              serviceSlug: row.slug,
              serviceTitle: row.title,
              offeringKind: row.kind,
            })])}
          </StatusBadge>
          <span className="os-table__sub">{t(locale, SERVICE_OFFERING_KIND_LABELS[row.kind])}</span>
        </span>
      ),
    },
    {
      key: 'status',
      header: t(locale, 'colStatus'),
      render: (row: (typeof rows.docs)[number]) => (
        <EnumBadge domain="serviceOfferingStatus" value={String(row.status)} locale={locale} />
      ),
    },
    {
      key: 'audience',
      header: t(locale, 'fieldAudienceEligibility'),
      render: (row: (typeof rows.docs)[number]) => String(row.audienceEligibility ?? 'all'),
    },
    {
      key: 'updated',
      header: t(locale, 'colUpdated'),
      render: (row: (typeof rows.docs)[number]) => formatDateTime(row.updatedAt, intl),
    },
  ]

  if (!rows.docs.length) {
    return (
      <EmptyState
        title={t(locale, 'serviceOfferingsEmpty')}
        action={{
          href: '/admin/collections/service-offerings/create',
          label: t(locale, 'serviceOfferingCreate'),
        }}
      />
    )
  }

  return (
    <div className="os-stack">
      <div className="os-cluster os-cluster--end">
        <a className="os-btn" href="/admin/collections/service-offerings/create">
          {t(locale, 'serviceOfferingCreate')}
        </a>
      </div>
      <DataTable
        caption={t(locale, 'navServiceOfferings')}
        columns={columns}
        rows={rows.docs}
        rowKey={(r) => String(r.id)}
      />
    </div>
  )
}
