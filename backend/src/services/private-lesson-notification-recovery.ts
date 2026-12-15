import type { Payload } from 'payload'

import type { CatalogLocale } from '@/lib/catalog-dto'
import { enqueuePrivateLessonNotification } from '@/services/private-lesson-notifications'

type ReceivedDoc = {
  id: number
  requestReference: string
  email: string
  preferredLocale?: CatalogLocale | null
  fullName?: string | null
  offeringSnapshot?: { title?: string | null; sessionCount?: number | null } | null
}

/**
 * Idempotent recovery when the PLR row exists but the received outbox row may be missing
 * (M3 — Payload create and outbox are not one transaction).
 */
export async function ensurePrivateLessonReceivedNotification(
  payload: Payload,
  doc: ReceivedDoc,
): Promise<void> {
  const locale = (doc.preferredLocale === 'en' ? 'en' : 'ar') as CatalogLocale
  await enqueuePrivateLessonNotification(payload, {
    kind: 'received',
    requestId: doc.id,
    requestReference: doc.requestReference,
    recipient: doc.email,
    locale,
    templatePayload: {
      fullName: doc.fullName ?? undefined,
      offeringTitle: doc.offeringSnapshot?.title ?? undefined,
      sessionCount: doc.offeringSnapshot?.sessionCount ?? undefined,
      requestReference: doc.requestReference,
    },
  })
}