import { DataTable } from '@/academy-os/components/ui/DataTable'
import { HypRetryVerifyButton } from '@/academy-os/components/HypRetryVerifyButton'
import { SectionPanel } from '@/academy-os/components/ui/SectionPanel'
import { t, type OsLocale } from '@/academy-os/i18n/messages'
import {
  listHypReturnEvidenceForStaffReview,
  type HypReturnEvidenceReviewItem,
} from '@/services/hyp-payment-review-queue'

type Props = {
  locale: OsLocale
}

export async function HypReturnEvidenceReviewSection({ locale }: Props) {
  const rows = await listHypReturnEvidenceForStaffReview(25)
  if (rows.length === 0) return null

  return (
    <SectionPanel title={t(locale, 'hypEvidenceSectionTitle')} description={t(locale, 'hypEvidenceSectionLead')}>
      <DataTable<HypReturnEvidenceReviewItem>
        caption={t(locale, 'hypEvidenceSectionTitle')}
        rows={rows}
        rowKey={(r) => r.evidenceId}
        columns={[
          {
            key: 'order',
            header: t(locale, 'navOrders'),
            primary: true,
            render: (r) => <span className="os-mono">{r.orderReference}</span>,
          },
          {
            key: 'state',
            header: t(locale, 'colHypEvidenceState'),
            render: (r) => r.state,
          },
          {
            key: 'attempts',
            header: t(locale, 'colAttempts'),
            numeric: true,
            render: (r) => String(r.attemptCount),
          },
          {
            key: 'code',
            header: t(locale, 'colHypLastCode'),
            render: (r) => r.lastResultCode ?? '—',
          },
          {
            key: 'txn',
            header: t(locale, 'colMaskedTxn'),
            render: (r) => r.maskedTransactionId ?? '—',
          },
          {
            key: 'actions',
            header: t(locale, 'colActions'),
            actions: true,
            render: (r) => <HypRetryVerifyButton evidenceId={r.evidenceId} locale={locale} />,
          },
        ]}
      />
    </SectionPanel>
  )
}