import { createHash } from 'node:crypto'

import type { ApplicantGender } from '@/lib/audience-eligibility'
import type { RegistrationServiceKind } from '@/lib/registration-constants'

export function registrationRequestFingerprint(input: {
  email: string
  fullName: string
  whatsappE164: string
  serviceKind: RegistrationServiceKind
  serviceSlug: string
  location: string
  gender: ApplicantGender
  customerNotes?: string
}): string {
  const payload = JSON.stringify({
    email: input.email.trim().toLowerCase(),
    fullName: input.fullName.trim(),
    whatsappE164: input.whatsappE164,
    serviceKind: input.serviceKind,
    serviceSlug: input.serviceSlug.trim(),
    location: input.location.trim(),
    gender: input.gender,
    customerNotes: input.customerNotes?.trim() ?? '',
  })
  return createHash('sha256').update(payload).digest('hex')
}

export function fingerprintFromRegistrationDoc(doc: {
  email: string
  fullName: string
  whatsappE164: string
  serviceKind: string
  serviceSnapshot?: { slug?: string | null } | null
  location?: string | null
  gender?: string | null
  customerNotes?: string | null
}): string {
  return registrationRequestFingerprint({
    email: doc.email,
    fullName: doc.fullName,
    whatsappE164: doc.whatsappE164,
    serviceKind: doc.serviceKind as RegistrationServiceKind,
    serviceSlug: doc.serviceSnapshot?.slug ?? '',
    location: doc.location ?? '',
    gender: (doc.gender as ApplicantGender) ?? 'prefer_not_say',
    customerNotes: doc.customerNotes ?? undefined,
  })
}