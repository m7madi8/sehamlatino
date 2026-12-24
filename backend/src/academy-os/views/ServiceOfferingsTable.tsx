import Link from 'next/link'
import type { Payload } from 'payload'

import { DataTable } from '@/academy-os/components/ui/DataTable'
import { EmptyState } from '@/academy-os/components/ui/EmptyState'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t, type OsLocale } from '@/academy-os/i18n/messages'
import { formatDateTime } from '@/academy-os/lib/format'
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
      render: (row: (typeof rows.docs)[number]) => <span className="os-mono">{row.kind}</span>,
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
      <div className="os-toolbar">
        <a className="os-button os-button--primary" href="/admin/collections/service-offerings/create">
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