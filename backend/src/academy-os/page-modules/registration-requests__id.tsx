import Link from 'next/link'
import { notFound } from 'next/navigation'

import { RegistrationRequestOpsForm } from '@/academy-os/components/RegistrationRequestOpsForm'
import { requireAdminSession } from '@/academy-os/auth/session'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { SectionPanel } from '@/academy-os/components/ui/SectionPanel'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { t } from '@/academy-os/i18n/messages'
import { formatDateTime, formatMinorAmount } from '@/academy-os/lib/format'
import { resolveRegistrationPackageSlug } from '@/lib/registration-package-catalog'
import { intlLocale } from '@/academy-os/i18n/messages'
import { REGISTRATION_REQUESTS_COLLECTION } from '@/lib/constants'
import type { RegistrationRequestStatus } from '@/lib/registration-constants'

type Params = Promise<{ id: string }>

export default async function RegistrationRequestDetailPage({ params }: { params: Params }) {
  const { id } = await params
  const requestId = Number(id)
  if (!Number.isFinite(requestId)) notFound()

  const { payload, locale } = await requireAdminSession()
  const intl = intlLocale(locale)

  let doc
  try {
    doc = await payload.findByID({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      id: requestId,
      depth: 1,
      overrideAccess: true,
    })
  } catch {
    notFound()
  }

  const snap = doc.serviceSnapshot as {
    title?: string
    pricingMode?: string
    selectedPackageSlug?: string
  } | null
  const selectedPackageSlug =
    snap?.selectedPackageSlug ?? resolveRegistrationPackageSlug(doc) ?? null
  const approvalMinor = doc.approvalSnapshot?.finalPriceMinor
  const approvalCurrency = doc.approvalSnapshot?.currency
  const linkedOrder =
    typeof doc.linkedOrder === 'object' && doc.linkedOrder ? doc.linkedOrder : null
  const history = (doc.statusHistory as { toStatus?: string; changedAt?: string; note?: string }[] | null) ?? []

  return (
    <>
      <PageHeader title={doc.requestReference} description={snap?.title ?? doc.serviceKind} />

      <div className="os-grid-2">
        <SectionPanel title={t(locale, 'regApplicant')}>
          <dl className="os-kv os-kv--stacked">
            <dt>{t(locale, 'regColName')}</dt>
            <dd>{doc.fullName}</dd>
            <dt>{t(locale, 'regColPhone')}</dt>
            <dd className="os-ltr">{doc.whatsappE164}</dd>
            <dt>Email</dt>
            <dd className="os-ltr">{doc.email}</dd>
            <dt>{t(locale, 'regColLocation')}</dt>
            <dd>{doc.location}</dd>
            <dt>{t(locale, 'regGender')}</dt>
            <dd>{doc.gender}</dd>
            <dt>{t(locale, 'regColStatus')}</dt>
            <dd>
              <EnumBadge domain="registrationRequestStatus" value={doc.status} locale={locale} />
            </dd>
            <dt>{t(locale, 'regColDate')}</dt>
            <dd>{formatDateTime(doc.createdAt, intl)}</dd>
            {doc.customerNotes ? (
              <>
                <dt>{t(locale, 'regNotes')}</dt>
                <dd>{doc.customerNotes}</dd>
              </>
            ) : null}
            {typeof approvalMinor === 'number' && approvalCurrency ? (
              <>
                <dt>{t(locale, 'plrFinalPrice')}</dt>
                <dd>{formatMinorAmount(approvalMinor, approvalCurrency, intl)}</dd>
              </>
            ) : null}
          </dl>
          {linkedOrder ? (
            <div className="os-stack os-stack--sm">
              <p>
                <Link className="os-table__primary" href={`/os/orders/${linkedOrder.id}`}>
                  {t(locale, 'regLinkedOrder')}
                </Link>
              </p>
              <dl className="os-kv os-kv--compact">
                <dt>{t(locale, 'regPaymentStatus')}</dt>
                <dd>{linkedOrder.paymentStatus ?? '—'}</dd>
              </dl>
            </div>
          ) : null}
          {doc.paymentLinkUrl ? <p className="os-muted os-ltr">{doc.paymentLinkUrl}</p> : null}
        </SectionPanel>

        <SectionPanel>
          {history.length ? (
            <details className="os-disclosure">
              <summary>{t(locale, 'regStatusHistory')}</summary>
              <ul className="os-timeline">
                {history.map((row, i) => (
                  <li key={i}>
                    <span>
                      {row.toStatus}
                      {row.note ? ` — ${row.note}` : ''}
                    </span>
                    {row.changedAt ? <span className="os-muted">{formatDateTime(row.changedAt, intl)}</span> : null}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          <RegistrationRequestOpsForm
            requestId={requestId}
            locale={locale}
            status={doc.status as RegistrationRequestStatus}
            internalNotes={doc.internalNotes}
            pricingMode={snap?.pricingMode}
            selectedPackageSlug={selectedPackageSlug}
          />
        </SectionPanel>
      </div>
    </>
  )
}
