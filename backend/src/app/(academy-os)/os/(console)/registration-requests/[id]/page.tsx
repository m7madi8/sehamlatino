import Link from 'next/link'
import { notFound } from 'next/navigation'

import { RegistrationRequestOpsForm } from '@/academy-os/components/RegistrationRequestOpsForm'
import { requireAdminSession } from '@/academy-os/auth/session'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { t } from '@/academy-os/i18n/messages'
import { formatDateTime } from '@/academy-os/lib/format'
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

  const snap = doc.serviceSnapshot as { title?: string; pricingMode?: string } | null
  const linkedOrder =
    typeof doc.linkedOrder === 'object' && doc.linkedOrder ? doc.linkedOrder : null

  return (
    <>
      <PageHeader title={doc.requestReference} description={snap?.title ?? doc.serviceKind} />

      <div className="os-grid os-grid--2">
        <section className="os-card os-stack">
          <h2 className="os-card__title">{t(locale, 'regApplicant')}</h2>
          <dl className="os-dl">
            <dt>{t(locale, 'regColName')}</dt>
            <dd>{doc.fullName}</dd>
            <dt>{t(locale, 'regColPhone')}</dt>
            <dd dir="ltr">{doc.whatsappE164}</dd>
            <dt>Email</dt>
            <dd dir="ltr">{doc.email}</dd>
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
          </dl>
          {linkedOrder ? (
            <>
              <p>
                <Link className="os-link" href={`/os/orders/${linkedOrder.id}`}>
                  {t(locale, 'regLinkedOrder')}
                </Link>
              </p>
              <dl className="os-dl">
                <dt>{t(locale, 'regPaymentStatus')}</dt>
                <dd>{linkedOrder.paymentStatus ?? '—'}</dd>
              </dl>
            </>
          ) : null}
          {doc.paymentLinkUrl ? (
            <p className="os-text-muted" dir="ltr">
              {doc.paymentLinkUrl}
            </p>
          ) : null}
        </section>

        <section className="os-card os-stack">
          {(doc.statusHistory as { toStatus?: string; changedAt?: string; note?: string }[] | null)?.length ? (
            <p>
              <details>
                <summary className="os-link">{t(locale, 'regStatusHistory')}</summary>
                <ul className="os-list">
                  {(doc.statusHistory as { toStatus?: string; changedAt?: string; note?: string }[]).map((row, i) => (
                    <li key={i}>
                      {row.toStatus} — {row.note}{' '}
                      {row.changedAt ? formatDateTime(row.changedAt, intl) : ''}
                    </li>
                  ))}
                </ul>
              </details>
            </p>
          ) : null}
          <RegistrationRequestOpsForm
            requestId={requestId}
            locale={locale}
            status={doc.status as RegistrationRequestStatus}
            internalNotes={doc.internalNotes}
            pricingMode={snap?.pricingMode}
            whatsappStatus={doc.whatsappStatus}
            whatsappPaidStatus={doc.whatsappPaidStatus}
            whatsappLastError={doc.whatsappLastError}
            whatsappAttempts={doc.whatsappAttempts}
          />
        </section>
      </div>
    </>
  )
}