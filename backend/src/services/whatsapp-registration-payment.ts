import type { Payload } from 'payload'

import { getEnv } from '@/lib/env'
import { isDisplayCurrency } from '@/lib/catalog-currency'
import { formatMinorForEmail } from '@/email/format-money'
import { REGISTRATION_REQUESTS_COLLECTION } from '@/lib/constants'
import { resolveRegistrationWhatsAppCharge } from '@/services/registration-payment'
import {
  isWhatsAppGiftConfigured,
  sanitizeWhatsAppError,
  type WhatsAppFetchFn,
  type WhatsAppSendResult,
} from '@/services/whatsapp-cloud'

const DEFAULT_GRAPH_VERSION = 'v21.0'
const REQUEST_TIMEOUT_MS = 15_000

export function isWhatsAppPaymentConfigured(): boolean {
  const env = getEnv()
  return Boolean(
    env.WHATSAPP_ACCESS_TOKEN &&
      env.WHATSAPP_PHONE_NUMBER_ID &&
      env.WHATSAPP_PAYMENT_TEMPLATE_NAME,
  )
}

export function isWhatsAppPaymentConfirmedConfigured(): boolean {
  const env = getEnv()
  return Boolean(
    env.WHATSAPP_ACCESS_TOKEN &&
      env.WHATSAPP_PHONE_NUMBER_ID &&
      env.WHATSAPP_PAYMENT_CONFIRMED_TEMPLATE_NAME,
  )
}

function templateParam(value: string, max = 120): { type: 'text'; text: string } {
  const text = value.replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, max)
  return { type: 'text', text: text || '-' }
}

export async function sendRegistrationWhatsAppTemplate(
  input: {
    toE164: string
    templateName: string
    languageCode: string
    bodyParameters: string[]
  },
  fetchFn?: WhatsAppFetchFn,
): Promise<WhatsAppSendResult> {
  const env = getEnv()
  const token = env.WHATSAPP_ACCESS_TOKEN
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID
  if (!token || !phoneNumberId || !input.templateName) {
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
      name: input.templateName,
      language: { code: input.languageCode },
      components: [
        {
          type: 'body',
          parameters: input.bodyParameters.map((p) => templateParam(p)),
        },
      ],
    },
  }

  const doFetch = fetchFn ?? fetch
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const res = await doFetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    const json = (await res.json().catch(() => ({}))) as {
      messages?: { id?: string }[]
      error?: { message?: string }
    }
    if (!res.ok) {
      const reason = sanitizeWhatsAppError(json.error?.message ?? `http_${res.status}`, [token])
      return { status: 'failed', reason, retryable: res.status >= 500 || res.status === 429 }
    }
    return { status: 'sent', messageId: json.messages?.[0]?.id ?? null }
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'whatsapp_send_failed'
    return { status: 'failed', reason: sanitizeWhatsAppError(reason, [token]), retryable: true }
  } finally {
    clearTimeout(timer)
  }
}

type DeliverOpts = {
  forceResend?: boolean
  fetchFn?: WhatsAppFetchFn
}

async function persistWhatsAppFields(
  payload: Payload,
  requestId: number,
  patch: {
    whatsappStatus?: 'not_sent' | 'sent' | 'failed' | 'not_configured'
    whatsappPaidStatus?: 'not_sent' | 'sent' | 'failed' | 'not_configured'
    whatsappAttempts?: number
    whatsappIdempotencyKey?: string
    whatsappPaidIdempotencyKey?: string
    whatsappLastError?: string | null
  },
) {
  await payload.update({
    collection: REGISTRATION_REQUESTS_COLLECTION,
    id: requestId,
    data: patch,
    overrideAccess: true,
  })
}

export async function deliverRegistrationPaymentWhatsApp(
  payload: Payload,
  input: {
    requestId: number
    requestReference: string
    toE164: string
    fullName: string
    serviceTitle: string
    amountMinor: number
    currency: string
    paymentUrl: string
  },
  options?: DeliverOpts,
): Promise<WhatsAppSendResult> {
  const env = getEnv()
  const idemKey = `registration_payment:${input.requestReference}`
  const locale = 'ar' as const
  const currency = isDisplayCurrency(input.currency) ? input.currency : 'ILS'
  const amountLabel = formatMinorForEmail(input.amountMinor, currency, locale)

  const current = await payload.findByID({
    collection: REGISTRATION_REQUESTS_COLLECTION,
    id: input.requestId,
    depth: 0,
    overrideAccess: true,
  })
  const prevAttempts =
    typeof current.whatsappAttempts === 'number' && Number.isFinite(current.whatsappAttempts)
      ? current.whatsappAttempts
      : 0

  if (
    !options?.forceResend &&
    current.whatsappStatus === 'sent' &&
    current.whatsappIdempotencyKey === idemKey &&
    current.paymentLinkUrl === input.paymentUrl
  ) {
    return { status: 'sent', messageId: null }
  }

  if (!isWhatsAppPaymentConfigured()) {
    await persistWhatsAppFields(payload, input.requestId, {
      whatsappStatus: 'not_configured',
      whatsappIdempotencyKey: idemKey,
      whatsappLastError: 'payment_template_not_configured',
    })
    return { status: 'not_configured' }
  }

  const templateName = env.WHATSAPP_PAYMENT_TEMPLATE_NAME ?? 'seham_payment_link'
  const language =
    env.WHATSAPP_PAYMENT_TEMPLATE_LANGUAGE ?? env.WHATSAPP_GIFT_TEMPLATE_LANGUAGE ?? 'ar'

  const result = await sendRegistrationWhatsAppTemplate(
    {
      toE164: input.toE164,
      templateName,
      languageCode: language,
      bodyParameters: [input.fullName, input.serviceTitle, amountLabel, input.paymentUrl],
    },
    options?.fetchFn,
  )

  await persistWhatsAppFields(payload, input.requestId, {
    whatsappIdempotencyKey: idemKey,
    whatsappAttempts: result.status === 'failed' ? prevAttempts + 1 : prevAttempts,
    whatsappStatus:
      result.status === 'sent'
        ? 'sent'
        : result.status === 'not_configured'
          ? 'not_configured'
          : 'failed',
    whatsappLastError:
      result.status === 'failed' ? (result.reason ?? 'send_failed') : result.status === 'not_configured' ? 'not_configured' : null,
  })

  return result
}

export async function deliverRegistrationPaymentConfirmedWhatsApp(
  payload: Payload,
  input: {
    requestId: number
    requestReference: string
    orderReference: string
    toE164: string
    fullName: string
    serviceTitle: string
    amountMinor: number
    currency: string
  },
  options?: DeliverOpts,
): Promise<WhatsAppSendResult> {
  const env = getEnv()
  const idemKey = `registration_paid:${input.requestReference}:${input.orderReference}`
  const locale = 'ar' as const
  const currency = isDisplayCurrency(input.currency) ? input.currency : 'ILS'
  const amountLabel = formatMinorForEmail(input.amountMinor, currency, locale)

  const current = await payload.findByID({
    collection: REGISTRATION_REQUESTS_COLLECTION,
    id: input.requestId,
    depth: 0,
    overrideAccess: true,
  })

  if (!options?.forceResend && current.whatsappPaidStatus === 'sent' && current.whatsappPaidIdempotencyKey === idemKey) {
    return { status: 'sent', messageId: null }
  }

  if (!isWhatsAppPaymentConfirmedConfigured()) {
    await persistWhatsAppFields(payload, input.requestId, {
      whatsappPaidStatus: 'not_configured',
      whatsappPaidIdempotencyKey: idemKey,
      whatsappLastError: 'payment_confirmed_template_not_configured',
    })
    return { status: 'not_configured' }
  }

  const templateName = env.WHATSAPP_PAYMENT_CONFIRMED_TEMPLATE_NAME ?? 'seham_payment_confirmed'
  const language =
    env.WHATSAPP_PAYMENT_CONFIRMED_TEMPLATE_LANGUAGE ??
    env.WHATSAPP_PAYMENT_TEMPLATE_LANGUAGE ??
    'ar'

  const result = await sendRegistrationWhatsAppTemplate(
    {
      toE164: input.toE164,
      templateName,
      languageCode: language,
      bodyParameters: [input.fullName, input.serviceTitle, amountLabel, input.orderReference],
    },
    options?.fetchFn,
  )

  await persistWhatsAppFields(payload, input.requestId, {
    whatsappPaidIdempotencyKey: idemKey,
    whatsappPaidStatus:
      result.status === 'sent'
        ? 'sent'
        : result.status === 'not_configured'
          ? 'not_configured'
          : 'failed',
    whatsappLastError:
      result.status === 'failed' ? (result.reason ?? 'send_failed') : result.status === 'not_configured' ? 'not_configured' : null,
  })

  return result
}

export async function processDueRegistrationWhatsAppRetries(payload: Payload): Promise<number> {
  const rows = await payload.find({
    collection: REGISTRATION_REQUESTS_COLLECTION,
    where: {
      and: [
        { status: { equals: 'payment_pending' } },
        { whatsappStatus: { equals: 'failed' } },
        { whatsappAttempts: { less_than: 5 } },
      ],
    },
    limit: 10,
    overrideAccess: true,
  })
  let processed = 0
  for (const doc of rows.docs) {
    if (!doc.paymentLinkUrl || !doc.whatsappE164) continue
    const snap = doc.serviceSnapshot as { title?: string } | null
    let charge: { amountMinor: number; currency: string }
    try {
      charge = await resolveRegistrationWhatsAppCharge(payload, doc)
    } catch {
      continue
    }
    await deliverRegistrationPaymentWhatsApp(
      payload,
      {
        requestId: doc.id,
        requestReference: doc.requestReference,
        toE164: doc.whatsappE164,
        fullName: doc.fullName,
        serviceTitle: snap?.title ?? 'Seham Latino',
        amountMinor: charge.amountMinor,
        currency: charge.currency,
        paymentUrl: doc.paymentLinkUrl,
      },
      { forceResend: true },
    )
    processed += 1
  }
  return processed
}