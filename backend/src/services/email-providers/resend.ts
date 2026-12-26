export type ResendAttachment = {
  filename: string
  content: string
}

export type ResendSendInput = {
  apiKey: string
  from: string
  replyTo?: string
  to: string
  subject: string
  html: string
  text: string
  attachments?: ResendAttachment[]
  /** Stable per outbox event so provider retries cannot create a second message. */
  idempotencyKey?: string
  /** Upper bound on provider HTTP wait (default 120s when omitted). */
  timeoutMs?: number
  /** Aborts fetch when the outbox claim lease is lost. */
  abortSignal?: AbortSignal
}

export type ResendSendResult =
  | { acceptance: 'accepted'; id: string }
  | { acceptance: 'rejected'; reason: string; retryable: boolean }
  | { acceptance: 'error'; reason: string; retryable: boolean }

const RETRYABLE_HTTP = new Set([408, 429, 500, 502, 503, 504])

function isRetryableStatus(status: number): boolean {
  return RETRYABLE_HTTP.has(status)
}

function linkAbortSignals(a: AbortSignal, b: AbortSignal): AbortSignal {
  if (typeof AbortSignal.any === 'function') {
    return AbortSignal.any([a, b])
  }
  if (a.aborted || b.aborted) {
    return a.aborted ? a : b
  }
  const linked = new AbortController()
  const forward = () => linked.abort()
  a.addEventListener('abort', forward, { once: true })
  b.addEventListener('abort', forward, { once: true })
  return linked.signal
}

async function parseResendResponse(res: Response): Promise<ResendSendResult> {
  const parsed = (await res.json().catch(() => ({}))) as { id?: string; message?: string }
  const reason = parsed.message || `Resend HTTP ${res.status}`

  if (res.status >= 200 && res.status < 300 && parsed.id) {
    return { acceptance: 'accepted', id: parsed.id }
  }

  const retryable = isRetryableStatus(res.status)
  if (res.status >= 400 && res.status < 500 && res.status !== 429) {
    return { acceptance: 'rejected', reason, retryable: false }
  }
  return { acceptance: 'error', reason, retryable }
}

/**
 * Sends via Resend HTTP API. Acceptance means the provider accepted the message for delivery,
 * not confirmed inbox delivery.
 * @see https://resend.com/docs/api-reference/emails/send-email
 */
export async function sendViaResend(input: ResendSendInput): Promise<ResendSendResult> {
  try {
    const body: Record<string, unknown> = {
      from: input.from,
      to: [input.to],
      subject: input.subject,
      html: input.html,
      text: input.text,
    }
    if (input.replyTo) body.reply_to = input.replyTo
    if (input.attachments?.length) {
      body.attachments = input.attachments.map((a) => ({
        filename: a.filename,
        content: a.content,
      }))
    }

    const timeoutMs = input.timeoutMs ?? 120_000
    if (input.abortSignal?.aborted) {
      return { acceptance: 'error', reason: 'notification_claim_lost', retryable: true }
    }

    const timeoutController = new AbortController()
    const timeoutId = setTimeout(() => timeoutController.abort(), timeoutMs)
    const signal = input.abortSignal
      ? linkAbortSignals(input.abortSignal, timeoutController.signal)
      : timeoutController.signal

    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${input.apiKey}`,
          'Content-Type': 'application/json',
          ...(input.idempotencyKey ? { 'Idempotency-Key': input.idempotencyKey } : {}),
        },
        body: JSON.stringify(body),
        signal,
      })
      return await parseResendResponse(res)
    } catch (err) {
      if (input.abortSignal?.aborted) {
        return { acceptance: 'error', reason: 'notification_claim_lost', retryable: true }
      }
      const reason = err instanceof Error ? err.message : 'Resend request failed'
      return { acceptance: 'error', reason, retryable: true }
    } finally {
      clearTimeout(timeoutId)
    }
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Resend request failed'
    return { acceptance: 'error', reason, retryable: true }
  }
}

/** Redact secrets from provider error messages before persisting to outbox. */
export function sanitizeProviderReason(reason: string, apiKey?: string): string {
  let out = reason
  if (apiKey && apiKey.length > 8) {
    out = out.split(apiKey).join('[REDACTED_API_KEY]')
  }
  if (/Bearer\s+\S+/i.test(out)) {
    out = out.replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]')
  }
  return out.slice(0, 500)
}
