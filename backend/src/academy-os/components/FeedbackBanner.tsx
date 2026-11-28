'use client'

export function FeedbackBanner({ tone, message }: { tone: 'ok' | 'error'; message: string }) {
  if (!message) return null
  return (
    <p
      className="aos-status"
      role="status"
      style={{
        color: tone === 'ok' ? 'var(--aos-burgundy)' : '#8b1a1a',
        background: tone === 'ok' ? 'rgba(90, 20, 40, 0.06)' : 'rgba(139, 26, 26, 0.08)',
        padding: '0.55rem 0.75rem',
        borderRadius: 8,
      }}
    >
      {message}
    </p>
  )
}