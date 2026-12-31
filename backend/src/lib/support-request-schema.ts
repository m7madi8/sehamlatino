import { resolveWhatsAppPhone } from '@/lib/whatsapp-phone'

export const SUPPORT_REQUEST_CATEGORIES = ['account', 'payment', 'library', 'other'] as const
export type SupportRequestCategory = (typeof SUPPORT_REQUEST_CATEGORIES)[number]

/** Public JSON body for POST /api/academy/v1/support-requests — support only, no commerce fields. */
export type SupportRequestBody = {
  category: SupportRequestCategory
  fullName: string
  email: string
  message: string
  whatsappCountryCode: string
  whatsappNationalNumber: string
  whatsappE164: string
  /** Anti-spam; must be empty. Not shown to visitors as a form field label. */
  honeypot?: string
}

const ALLOWED_BODY_KEYS = new Set([
  'category',
  'fullName',
  'email',
  'message',
  'whatsappCountryCode',
  'whatsappNationalNumber',
  'honeypot',
])

/** Registration / checkout fields must never be accepted on the support endpoint. */
const FORBIDDEN_BODY_KEYS = new Set([
  'intent',
  'promoCode',
  'packageSlug',
  'serviceKind',
  'serviceSlug',
  'finalPriceMinor',
  'status',
  'location',
  'gender',
  'customerNotes',
  'offeringSlug',
  'preferredLocale',
])

export class SupportRequestSchemaError extends Error {
  constructor(
    message: string,
    readonly code: 'forbidden_fields' | 'invalid_body',
    readonly status = 400,
  ) {
    super(message)
    this.name = 'SupportRequestSchemaError'
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new SupportRequestSchemaError('Invalid request body.', 'invalid_body')
  }
  return value as Record<string, unknown>
}

function readString(record: Record<string, unknown>, key: string): string {
  const v = record[key]
  if (v == null) return ''
  return typeof v === 'string' ? v : String(v)
}

export function parseSupportRequestBody(raw: unknown): SupportRequestBody {
  const record = asRecord(raw)
  const keys = Object.keys(record)

  for (const key of keys) {
    if (FORBIDDEN_BODY_KEYS.has(key)) {
      throw new SupportRequestSchemaError(
        'This endpoint accepts technical support requests only.',
        'forbidden_fields',
      )
    }
    if (!ALLOWED_BODY_KEYS.has(key)) {
      throw new SupportRequestSchemaError('Unexpected field in support request.', 'forbidden_fields')
    }
  }

  const categoryRaw = readString(record, 'category').trim().toLowerCase()
  if (!(SUPPORT_REQUEST_CATEGORIES as readonly string[]).includes(categoryRaw)) {
    throw new SupportRequestSchemaError('Invalid support category.', 'invalid_body')
  }

  const whatsappCountryCode = readString(record, 'whatsappCountryCode')
  const whatsappNationalNumber = readString(record, 'whatsappNationalNumber')
  const phone = resolveWhatsAppPhone(whatsappCountryCode, whatsappNationalNumber)
  if (!phone.ok) {
    throw new SupportRequestSchemaError(
      phone.code === 'required' ? 'Phone number is required.' : 'Invalid phone number.',
      'invalid_body',
    )
  }

  return {
    category: categoryRaw as SupportRequestCategory,
    fullName: readString(record, 'fullName'),
    email: readString(record, 'email'),
    message: readString(record, 'message'),
    whatsappCountryCode: phone.code,
    whatsappNationalNumber: phone.national,
    whatsappE164: phone.e164,
    honeypot: readString(record, 'honeypot') || undefined,
  }
}