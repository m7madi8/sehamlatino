'use client'

export default function AcademyOsConsoleError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const timedOut = /timeout exceeded when trying to connect/i.test(error.message)
  return (
    <div className="os-stack" role="alert">
      <p className="os-banner os-banner--error">
        {timedOut
          ? 'Database connection timed out. Retry the same action.'
          : 'This Academy OS action could not be completed. Retry, or return to the previous page.'}
      </p>
      {error.digest ? <p className="os-muted">Ref: {error.digest}</p> : null}
      <button type="button" className="os-btn" onClick={() => reset()}>
        Retry
      </button>
    </div>
  )
}
