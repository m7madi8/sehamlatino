import { getEnv } from '@/lib/env'

/**
 * Meta WhatsApp Cloud API — template messages only (business-initiated conversations require
 * pre-approved templates). Secrets (access token) are never logged or returned.
 */

const DEFAULT_GRAPH_VERSION = 'v21.0'
const DEFAULT_TEMPLATE_LANGUAGE = 'ar'
const REQUEST_TIMEOUT_MS = 15_000

export type WhatsAppFetchFn = (url: string, init: RequestInit) => Promise<Response>

export type WhatsAppSendResult =
  | { status: 'sent'; messageId: string | null }
  | { status: 'not_configured' }
  | { status: 'failed'; reason: string; retryable: boolean }

export type SendGiftWhatsAppTemplateInput = {
  /** E.164-style number, with or without leading `+`. */
  toE164: string
  recipientName: string
  senderName: string
  giftUrl: string
  /** Stored greeting. Sent only when the approved template has a fourth body variable. */
  giftMessage?: string | null
}

export function isWhatsAppGiftConfigured(): boolean {
  const env = getEnv()
  return Boolean(
    env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID && env.WHATSAPP_GIFT_TEMPLATE_NAME,
  )
}

/** Template body parameters must be single-line, and Meta rejects long runs of spaces. */
function templateParam(value: string, max = 120): { type: 'text'; text: string } {
  const text = value.replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, max)
  return { type: 'text', text: text || '-' }
}

/** Remove anything that could echo credentials from a provider error string. */
export function sanitizeWhatsAppError(raw: string, secrets: (string | undefined)[] = []): string {
  let out = raw
  for (const secret of secrets) {
    if (secret) out = out.split(secret).join('[redacted]')
  }
  return out.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]').slice(0, 300)
}

type MetaSendResponse = {
  messages?: { id?: string }[]
  error?: { message?: string; code?: number; error_data?: { details?: string } }
}

export async function sendGiftWhatsAppTemplate(
  input: SendGiftWhatsAppTemplateInput,
  options?: { fetchFn?: WhatsAppFetchFn },
): Promise<WhatsAppSendResult> {
  const env = getEnv()
  const token = env.WHATSAPP_ACCESS_TOKEN
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID
  const templateName = env.WHATSAPP_GIFT_TEMPLATE_NAME
  if (!token || !phoneNumberId || !templateName) {
    return { status: 'not_configured' }
  }

  const to = input.toE164.replace(/\D/g, '')
  if (to.length < 7 || to.length > 15) {
    return { status: 'failed', reason: 'invalid_recipient_number', retryable: false }
  }

  const version = env.WHATSAPP_GRAPH_API_VERSION ?? DEFAULT_GRAPH_VERSION
  const url = `https://graph.facebook.com/${encodeURIComponent(version)}/${encodeURIComponent(phoneNumberId)}/messages`
  const body = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'template',
    template: {
      name: templateName,
      language: { code: env.WHATSAPP_GIFT_TEMPLATE_LANGUAGE ?? DEFAULT_TEMPLATE_LANGUAGE },
      components: [
        {
          type: 'body',
          parameters: [
            templateParam(input.recipientName),
            templateParam(input.senderName),
            // URL carries the secret landing token — keep intact (no truncation of the path).
            { type: 'text', text: input.giftUrl },
            // The approved template has three variables. A fourth is sent only after Meta approval.
            ...(env.WHATSAPP_GIFT_TEMPLATE_INCLUDES_MESSAGE
              ? [templateParam(input.giftMessage || '', 500)]
              : []),
          ],
        },
      ],
    },
  }

  const fetchFn: WhatsAppFetchFn = options?.fetchFn ?? ((u, init) => fetch(u, init))

  try {
    const res = await fetchFn(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })

    const json = (await res.json().catch(() => ({}))) as MetaSendResponse
    if (res.ok) {
      return { status: 'sent', messageId: json.messages?.[0]?.id ?? null }
    }

    const detail =
      json.error?.error_data?.details ?? json.error?.message ?? `whatsapp_http_${res.status}`
    return {
      status: 'failed',
      reason: sanitizeWhatsAppError(detail, [token, input.giftUrl]),
      retryable: res.status === 429 || res.status >= 500,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'whatsapp_request_failed'
    return {
      status: 'failed',
      reason: sanitizeWhatsAppError(message, [token, input.giftUrl]),
      retryable: true,
    }
  }
}
