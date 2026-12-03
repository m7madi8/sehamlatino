'use client'

import { CircleAlert, CircleCheck, X } from 'lucide-react'

type Props = {
  tone: 'ok' | 'error'
  message: string
  onDismiss?: () => void
  dismissLabel?: string
}

/**
 * Persistent feedback: stays until dismissed or replaced. The live region wrapper
 * is always mounted by the caller via <FeedbackRegion> so announcements are reliable.
 */
export function FeedbackBanner({ tone, message, onDismiss, dismissLabel }: Props) {
  if (!message) return null
  const Icon = tone === 'ok' ? CircleCheck : CircleAlert
  return (
    <div className={`os-banner os-banner--${tone}`}>
      <Icon size={18} aria-hidden />
      <p className="os-banner__text">{message}</p>
      {onDismiss ? (
        <button type="button" className="os-icon-btn os-banner__dismiss" onClick={onDismiss} aria-label={dismissLabel}>
          <X size={16} aria-hidden />
        </button>
      ) : null}
    </div>
  )
}

export function FeedbackRegion({
  feedback,
  onDismiss,
  dismissLabel,
}: {
  feedback: { tone: 'ok' | 'error'; text: string } | null
  onDismiss: () => void
  dismissLabel: string
}) {
  return (
    <div className="os-live" role="status" aria-live="polite" aria-atomic="true">
      {feedback ? (
        <FeedbackBanner tone={feedback.tone} message={feedback.text} onDismiss={onDismiss} dismissLabel={dismissLabel} />
      ) : null}
    </div>
  )
}
