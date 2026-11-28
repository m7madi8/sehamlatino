import type { IntegrationRow } from '@/academy-os/lib/integration-status'
import type { OsLocale } from '@/academy-os/i18n/messages'
import { t } from '@/academy-os/i18n/messages'

export function integrationUiState(row: IntegrationRow, locale: OsLocale): string {
  if (
    row.state === 'configured' ||
    row.state === 'externally_verified' ||
    row.state === 'local_validated'
  ) {
    return t(locale, 'integrationConnected')
  }
  if (row.state === 'unavailable' || row.state === 'failed') return t(locale, 'integrationNeedsReview')
  return t(locale, 'integrationNeedsSetup')
}

export function integrationNeedsAttention(rows: IntegrationRow[]): IntegrationRow[] {
  return rows.filter(
    (r) =>
      r.state !== 'configured' &&
      r.state !== 'externally_verified' &&
      r.state !== 'local_validated',
  )
}