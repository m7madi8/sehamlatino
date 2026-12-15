import { createHash } from 'crypto'

import { normalizeEmail } from '@/lib/normalize-email'

export function privateLessonRequestFingerprint(input: {
  email: string
  fullName: string
  whatsappE164: string
  offeringSlug: string
  customerNotes?: string
}): string {
  const parts = [
    normalizeEmail(input.email),
    input.fullName.trim(),
    input.whatsappE164,
    input.offeringSlug.trim(),
    (input.customerNotes ?? '').trim(),
  ]
  return createHash('sha256').update(parts.join('|')).digest('hex')
}

export function fingerprintFromPrivateLessonRequestDoc(doc: {
  email: string
  fullName: string
  whatsappE164: string
  offeringSnapshot?: { slug?: string | null } | null
  customerNotes?: string | null
}): string {
  return privateLessonRequestFingerprint({
    email: doc.email,
    fullName: doc.fullName,
    whatsappE164: doc.whatsappE164,
    offeringSlug: doc.offeringSnapshot?.slug ?? '',
    customerNotes: doc.customerNotes ?? undefined,
  })
}

export function isPgUniqueViolation(err: unknown, constraintHint?: string): boolean {
  if (!err || typeof err !== 'object') return false
  const code = 'code' in err ? String((err as { code?: unknown }).code ?? '') : ''
  const constraint =
    'constraint' in err ? String((err as { constraint?: unknown }).constraint ?? '') : ''
  const message = err instanceof Error ? err.message : String(err)
  if (code !== '23505' && !/duplicate key|unique constraint/i.test(message)) return false
  if (!constraintHint) return true
  return (
    constraint.toLowerCase().includes(constraintHint.toLowerCase()) ||
    message.toLowerCase().includes(constraintHint.toLowerCase())
  )
}