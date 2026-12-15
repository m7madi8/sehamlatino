import Link from 'next/link'
import { notFound } from 'next/navigation'

import { requireAdminSession } from '@/academy-os/auth/session'
import { PrivateLessonRequestOpsForm } from '@/academy-os/components/PrivateLessonRequestOpsForm'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { SectionPanel } from '@/academy-os/components/ui/SectionPanel'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t } from '@/academy-os/i18n/messages'
import { formatDateTime } from '@/academy-os/lib/format'
import { whatsAppChatUrl } from '@/lib/whatsapp-phone'
import { PRIVATE_LESSON_REQUESTS_COLLECTION } from '@/lib/constants'
import type { PrivateLessonRequestStatus } from '@/lib/private-lesson-constants'

export default async function PrivateLessonRequestDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const requestId = Number(id)
  if (!Number.isFinite(requestId)) notFound()

  const { payload, locale } = await requireAdminSession()
  const intl = intlLocale(locale)

  const doc = await payload
    .findByID({ collection: PRIVATE_LESSON_REQUESTS_COLLECTION, id: requestId, depth: 1, overrideAccess: true })
    .catch(() => null)
  if (!doc) notFound()

  const waUrl = whatsAppChatUrl(doc.whatsappE164)
  const linked =
    doc.linkedStudent && typeof doc.linkedStudent === 'object' ? doc.linkedStudent : null

  return (
    <>
      <PageHeader
        back={{ href: '/os/private-lessons', label: t(locale, 'navPrivateLessons') }}
        title={doc.requestReference}
        meta={<EnumBadge domain="privateLessonRequestStatus" value={doc.status} locale={locale} />}
      />

      <div className="os-grid-2 os-grid-main-side">
        <div className="os-stack">
          <SectionPanel title={t(locale, 'plrReference')}>
            <dl className="os-kv">
              <dt>{t(locale, 'colCustomer')}</dt>
              <dd>{doc.fullName}</dd>
              <dt>{t(locale, 'email')}</dt>
              <dd className="os-ltr">{doc.email}</dd>
              <dt>{t(locale, 'plrWhatsApp')}</dt>
              <dd>
                <a href={waUrl} className="os-link os-ltr" target="_blank" rel="noopener noreferrer">
                  {doc.whatsappE164}
                </a>
                <span className="os-table__sub">
                  <a href={waUrl} className="os-btn os-btn--secondary os-btn--sm" target="_blank" rel="noopener noreferrer">
                    {t(locale, 'plrOpenWhatsApp')}
                  </a>
                </span>
              </dd>
              <dt>{t(locale, 'plrOffering')}</dt>
              <dd>
                {doc.offeringSnapshot?.title} ({doc.offeringSnapshot?.sessionCount} sessions)
              </dd>
              <dt>{t(locale, 'plrCustomerNotes')}</dt>
              <dd>{doc.customerNotes || t(locale, 'notSet')}</dd>
              <dt>{t(locale, 'orderCreatedAt')}</dt>
              <dd>{formatDateTime(doc.createdAt, intl)}</dd>
              {linked ? (
                <>
                  <dt>{t(locale, 'navStudents')}</dt>
                  <dd>
                    <Link href={`/os/students/${linked.id}`}>
                      {[linked.firstName, linked.lastName].filter(Boolean).join(' ') || linked.email}
                    </Link>
                  </dd>
                </>
              ) : null}
              {doc.approvalSnapshot?.finalPriceMinor ? (
                <>
                  <dt>{t(locale, 'plrFinalPrice')}</dt>
                  <dd>
                    {doc.approvalSnapshot.finalPriceMinor} {doc.approvalSnapshot.currency}
                  </dd>
                </>
              ) : null}
            </dl>
          </SectionPanel>

          <SectionPanel title={t(locale, 'plrStatusHistory')}>
            <ul className="os-timeline">
              {(doc.statusHistory ?? []).map((row, i) => (
                <li key={row.id ?? i}>
                  <span>
                    {row.fromStatus ? `${row.fromStatus} → ` : ''}
                    {row.toStatus}
                  </span>
                  <span className="os-table__sub">{formatDateTime(row.changedAt, intl)}</span>
                </li>
              ))}
            </ul>
          </SectionPanel>
        </div>

        <SectionPanel title={t(locale, 'navPrivateLessons')}>
          <PrivateLessonRequestOpsForm
            requestId={requestId}
            locale={locale}
            status={doc.status as PrivateLessonRequestStatus}
            internalNotes={doc.internalNotes}
            agreementDetails={doc.approvalSnapshot?.agreementDetails}
            approvedPriceMinor={doc.approvalSnapshot?.finalPriceMinor ?? null}
            currencyDefault={doc.approvalSnapshot?.currency ?? 'ILS'}
          />
        </SectionPanel>
      </div>
    </>
  )
}