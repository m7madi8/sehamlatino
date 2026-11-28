export type ResendSendInput = {
  apiKey: string
  from: string
  to: string
  subject: string
  html: string
  text: string
}

export type ResendSendResult =
  | { acceptance: 'accepted'; id: string }
  | { acceptance: 'rejected'; reason: string }
  | { acceptance: 'error'; reason: string }

/**
 * Sends via Resend HTTP API. Acceptance means the provider accepted the message for delivery,
 * not confirmed inbox delivery.
 * @see https://resend.com/docs/api-reference/emails/send-email
 */
export async function sendViaResend(input: ResendSendInput): Promise<ResendSendResult> {
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${input.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: input.from,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
    })

    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string }

    if (res.status >= 200 && res.status < 300 && body.id) {
      return { acceptance: 'accepted', id: body.id }
    }

    const reason = body.message || `Resend HTTP ${res.status}`
    if (res.status >= 400 && res.status < 500) {
      return { acceptance: 'rejected', reason }
    }
    return { acceptance: 'error', reason }
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Resend request failed'
    return { acceptance: 'error', reason }
  }
}