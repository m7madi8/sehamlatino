import type { MessageKey } from '@/academy-os/i18n/messages'
import type { PrivateLessonRequestStatus } from '@/lib/private-lesson-constants'

const FLOW: PrivateLessonRequestStatus[] = [
  'new',
  'under_review',
  'contacted',
  'approved',
  'payment_pending',
  'paid',
]

export function plrFlowSteps(): PrivateLessonRequestStatus[] {
  return FLOW
}

export function plrNextActionKey(status: string): MessageKey | null {
  switch (status) {
    case 'new':
      return 'plrStartReview'
    case 'under_review':
      return 'plrMarkContacted'
    case 'contacted':
      return 'plrSetPrice'
    case 'approved':
    case 'payment_pending':
      return 'plrAwaitingPayment'
    default:
      return null
  }
}
