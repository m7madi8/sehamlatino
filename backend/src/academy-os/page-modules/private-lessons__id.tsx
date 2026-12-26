import Link from 'next/link'
import { notFound } from 'next/navigation'

import { requireAdminSession } from '@/academy-os/auth/session'
import { PrivateLessonRequestOpsForm } from '@/academy-os/components/PrivateLessonRequestOpsForm'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { SectionPanel } from '@/academy-os/components/ui/SectionPanel'
import { EnumBadge, StatusBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t } from '@/academy-os/i18n/messages'
import { formatDateTime, formatMinorAmount } from '@/academy-os/lib/format'
import { plrFlowSteps, plrNextActionKey } from '@/academy-os/lib/plr-next-action'
import { statusLabel } from '@/academy-os/lib/status-labels'
import { classifyServiceCategory, SERVICE_CATEGORY_LABELS } from '@/academy-os/lib/service-category'
import { isDisplayCurrency } from '@/lib/catalog-currency'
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
  const next = plrNextActionKey(doc.status)
  const flow = plrFlowSteps()
  const currentIndex = flow.indexOf(doc.status as (typeof flow)[number])
  const approvalPrice = doc.approvalSnapshot?.finalPriceMinor
  const approvalCurrency = doc.approvalSnapshot?.currency
  const serviceCategory = classifyServiceCategory({
    serviceKind: 'private_lesson_offering',
    serviceSlug: doc.offeringSnapshot?.slug,
    serviceTitle: doc.offeringSnapshot?.title,
    packageIdentifier: doc.offeringSnapshot?.slug,
    packageTitle: doc.offeringSnapshot?.title,
    notes: doc.customerNotes,
  })

  return (
    <>
      <PageHeader
        back={{ href: '/os/services', label: t(locale, 'navServices') }}
        title={doc.requestReference}
        meta={
          <>
            <EnumBadge domain="privateLessonRequestStatus" value={doc.status} locale={locale} />
            {next ? <span className="os-muted">{t(locale, next)}</span> : null}
          </>
        }
      />

      <div className="os-flow" aria-label={t(locale, 'plrStatusHistory')}>
        {flow.map((step, i) => (
          <span key={step} className="os-cluster" style={{ gap: 6 }}>
            {i > 0 ? <span className="os-flow__sep" aria-hidden /> : null}
            <span
              className={`os-flow__step${currentIndex > i ? ' is-done' : ''}${currentIndex === i ? ' is-current' : ''}`}
            >
              {statusLabel('privateLessonRequestStatus', step, locale).label}
            </span>
          </span>
        ))}
      </div>

      <div className="os-ops">
        <aside className="os-ops__aside">
          <SectionPanel title={next ? t(locale, next) : t(locale, 'navPrivateLessons')} priority>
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
        </aside>

        <div className="os-stack">
          <SectionPanel title={doc.fullName}>
            <dl className="os-kv">
              <dt>{t(locale, 'email')}</dt>
              <dd className="os-ltr">{doc.email}</dd>
              <dt>{t(locale, 'plrWhatsApp')}</dt>
              <dd>
                <a href={waUrl} className="os-btn os-btn--secondary os-btn--sm os-ltr" target="_blank" rel="noopener noreferrer">
                  {t(locale, 'plrOpenWhatsApp')}
                </a>
                <span className="os-table__sub os-ltr">{doc.whatsappE164}</span>
              </dd>
              <dt>{t(locale, 'plrOffering')}</dt>
              <dd>
                {doc.offeringSnapshot?.title}
                {doc.offeringSnapshot?.sessionCount
                  ? ` · ${doc.offeringSnapshot.sessionCount}`
                  : null}
              </dd>
              <dt>{t(locale, 'serviceCategory')}</dt>
              <dd><StatusBadge>{t(locale, SERVICE_CATEGORY_LABELS[serviceCategory])}</StatusBadge></dd>
              <dt>{t(locale, 'plrCustomerNotes')}</dt>
              <dd>{doc.customerNotes || t(locale, 'notSet')}</dd>
              <dt>{t(locale, 'orderCreatedAt')}</dt>
              <dd>
                <time dateTime={doc.createdAt}>{formatDateTime(doc.createdAt, intl)}</time>
              </dd>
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
              {approvalPrice && approvalCurrency && isDisplayCurrency(approvalCurrency) ? (
                <>
                  <dt>{t(locale, 'plrFinalPrice')}</dt>
                  <dd>{formatMinorAmount(approvalPrice, approvalCurrency, intl)}</dd>
                </>
              ) : null}
            </dl>
          </SectionPanel>

          <SectionPanel title={t(locale, 'plrStatusHistory')}>
            <ul className="os-timeline">
              {(doc.statusHistory ?? []).map((row, i) => (
                <li key={row.id ?? i}>
                  <span>
                    {row.fromStatus
                      ? `${statusLabel('privateLessonRequestStatus', row.fromStatus, locale).label} → `
                      : ''}
                    {statusLabel('privateLessonRequestStatus', row.toStatus, locale).label}
                  </span>
                  <span className="os-table__sub">
                    <time dateTime={row.changedAt}>{formatDateTime(row.changedAt, intl)}</time>
                  </span>
                </li>
              ))}
            </ul>
          </SectionPanel>
        </div>
      </div>
    </>
  )
}
