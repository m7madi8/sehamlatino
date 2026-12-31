import type { Payload } from 'payload'

import type { ApplicantGender } from '@/lib/audience-eligibility'
import type { CatalogLocale } from '@/lib/catalog-dto'
import { isDisplayCurrency, type DisplayCurrency } from '@/lib/catalog-currency'
import { normalizeEmail, isValidEmail } from '@/lib/normalize-email'
import { isPgUniqueViolation } from '@/lib/private-lesson-idempotency'
import { withPgAdvisoryXactLock, withPgTransaction } from '@/lib/pg-pool'
import { ORDERS_COLLECTION, PAYMENTS_COLLECTION, REGISTRATION_REQUESTS_COLLECTION, STUDENTS_COLLECTION } from '@/lib/constants'
import { normalizePromoCode } from '@/lib/promo-code'
import { promoCodesGloballyDisabled, rejectPromoCodeInputIfDisabled } from '@/lib/promo-system-guard'
import {
  assertPackageSelectionMatchesService,
  isCouplesInPersonPackageSelection,
  normalizePackageSelectionToCatalogSlug,
} from '@/lib/registration-package-catalog'
import { formatMinorDisplay } from '@/lib/money-minor'
import {
  parseStaffIlsMajorToMinor,
  resolveAuthoritativeRegistrationCharge,
  resolvePackageCatalogPriceMinor,
} from '@/lib/registration-order-pricing'
import {
  REGISTRATION_SERVICE_KINDS,
  type RegistrationRequestStatus,
  type RegistrationServiceKind,
} from '@/lib/registration-constants'
import {
  fingerprintFromRegistrationDoc,
  registrationRequestFingerprint,
} from '@/lib/registration-idempotency'
import { generateRegistrationRequestReference } from '@/lib/registration-reference'
import { resolveWhatsAppPhone } from '@/lib/whatsapp-phone'
import { recordSecurityAudit } from '@/services/audit-log'
import {
  assertApplicantEligible,
  RegistrationCatalogError,
  resolveRegistrationService,
} from '@/services/registration-catalog'
import {
  issueRegistrationPayment,
  RegistrationPaymentError,
  resolveApprovedPriceMinor,
  resolveRegistrationWhatsAppCharge,
} from '@/services/registration-payment'
import {
  assertRegistrationRequestDeletable,
  PendingRequestDeleteError,
} from '@/services/pending-request-delete'
import {
  canTransitionRegistrationRequest,
  RegistrationRequestStateError,
} from '@/services/registration-request-state'
import {
  assertRegistrationPromoAtSubmit,
  resolveRegistrationPromoPricing,
} from '@/services/promo-registration'
import type { RegistrationRequest } from '@/payload-types'
import {
  buildRegistrationPaymentLinkSummary,
} from '@/lib/registration-email-payload'
import { bindRegistrationPaymentLink } from '@/lib/registration-payment-link'
import {
  safeEnqueueRegistrationNotification,
} from '@/services/registration-notifications'
import { CommerceError } from '@/services/commerce-errors'
import { validatePaymentCheckoutUrl, PaymentUrlValidationError } from '@/lib/validate-payment-url'

const CTX_SYSTEM = { registrationSystem: true as const }
const CTX_MANAGED = { registrationManagedUpdate: true as const }

export class RegistrationRequestError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status = 400,
  ) {
    super(message)
  }
}

export type SubmitRegistrationRequestInput = {
  serviceKind: string
  serviceSlug: string
  fullName: string
  email: string
  whatsappCountryCode: string
  whatsappNationalNumber: string
  location: string
  gender: string
  customerNotes?: string
  /** Visitor-selected package / in-person tier id — validated server-side; never a price. */
  packageSlug?: string
  preferredLocale: CatalogLocale
  idempotencyKey?: string
  honeypot?: string
  promoCode?: string
}

type StatusHistoryRow = {
  fromStatus?: string | null
  toStatus: string
  changedAt: string
  actorId?: number | null
  note?: string | null
}

function appendHistory(existing: StatusHistoryRow[] | null | undefined, row: StatusHistoryRow) {
  return [...(existing ?? []), row]
}

export type RegistrationPromoPreview =
  | {
      promoValid: true
      pricingAvailable: true
      currency: DisplayCurrency
      subtotalMinor: number
      discountMinor: number
      totalMinor: number
      subtotalDisplay: string
      discountDisplay: string
      totalDisplay: string
    }
  | { promoValid: true; pricingAvailable: false }
  | { promoValid: false }

export async function previewRegistrationPromoPricing(
  payload: Payload,
  input: {
    serviceKind: string
    serviceSlug: string
    packageSlug?: string
    promoCode: string
    email: string
    preferredLocale: CatalogLocale
  },
): Promise<RegistrationPromoPreview> {
  const promoCode = promoCodesGloballyDisabled() ? undefined : readStoredPromoCode(input.promoCode)
  if (!promoCode) {
    return { promoValid: false }
  }

  const kind = input.serviceKind as RegistrationServiceKind
  if (!REGISTRATION_SERVICE_KINDS.includes(kind) || !input.serviceSlug.trim()) {
    throw new RegistrationRequestError('Invalid registration service.', 'validation_error', 400)
  }

  const email = normalizeEmail(input.email.trim())
  if (!isValidEmail(email)) {
    throw new RegistrationRequestError('Email is required.', 'validation_error', 400)
  }

  const service = await resolveRegistrationService(payload, kind, input.serviceSlug.trim(), input.preferredLocale)
  const catalogPackageMinor = resolvePackageCatalogPriceMinor(
    normalizePackageSelectionToCatalogSlug(input.packageSlug),
  )
  let subtotalMinor: number | null = null
  const currency = (service.currency ?? 'ILS') as DisplayCurrency
  if (catalogPackageMinor != null) {
    subtotalMinor = catalogPackageMinor
  } else if (
    service.pricingMode === 'fixed' &&
    typeof service.defaultPriceMinor === 'number' &&
    service.defaultPriceMinor > 0
  ) {
    subtotalMinor = service.defaultPriceMinor
  }

  const studentMatch = await payload.find({
    collection: STUDENTS_COLLECTION,
    where: { email: { equals: email } },
    limit: 1,
    overrideAccess: true,
  })
  const linkedStudentId = studentMatch.docs[0]?.id ?? null

  await withPgTransaction(async (client) => {
    await assertRegistrationPromoAtSubmit(client, promoCode, service.slug, linkedStudentId)
  })

  if (subtotalMinor == null) {
    return { promoValid: true, pricingAvailable: false }
  }

  const promoDoc = {
    promoCode,
    linkedStudent: linkedStudentId,
  } as RegistrationRequest

  const pricing = await withPgTransaction(async (client) =>
    resolveRegistrationPromoPricing(client, promoDoc, service.slug, currency, subtotalMinor),
  )

  return {
    promoValid: true,
    pricingAvailable: true,
    currency,
    subtotalMinor: pricing.subtotalMinor,
    discountMinor: pricing.discountMinor,
    totalMinor: pricing.totalMinor,
    subtotalDisplay: formatMinorDisplay(pricing.subtotalMinor, currency),
    discountDisplay: formatMinorDisplay(pricing.discountMinor, currency),
    totalDisplay: formatMinorDisplay(pricing.totalMinor, currency),
  }
}

function readStoredPromoCode(input: string | undefined): string | undefined {
  const code = normalizePromoCode(String(input ?? ''))
  if (!code || code.length > 64) return undefined
  return code
}

function parseServiceKind(raw: string): RegistrationServiceKind {
  const k = raw.trim() as RegistrationServiceKind
  if (!REGISTRATION_SERVICE_KINDS.includes(k)) {
    throw new RegistrationRequestError('Invalid service kind.', 'validation_error')
  }
  return k
}

function parseGender(raw: string): { gender: ApplicantGender; provided: boolean } {
  const g = raw.trim()
  if (!g) return { gender: 'prefer_not_say', provided: false }
  if (!['female', 'male', 'other', 'prefer_not_say'].includes(g)) {
    throw new RegistrationRequestError('Invalid gender.', 'validation_error')
  }
  return { gender: g as ApplicantGender, provided: true }
}

async function withRegistrationLock<T>(requestId: number, fn: () => Promise<T>): Promise<T> {
  return withPgAdvisoryXactLock(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1), $2)', ['registration_request', requestId])
  }, fn)
}

async function findByIdempotencyKey(payload: Payload, key: string) {
  const prior = await payload.find({
    collection: REGISTRATION_REQUESTS_COLLECTION,
    where: { idempotencyKey: { equals: key } },
    limit: 1,
    overrideAccess: true,
  })
  return prior.docs[0] ?? null
}

export async function submitRegistrationRequest(
  payload: Payload,
  input: SubmitRegistrationRequestInput,
): Promise<{ requestReference: string; status: 'new' }> {
  if (input.honeypot?.trim()) {
    throw new RegistrationRequestError('Invalid submission.', 'spam_rejected', 400)
  }

  try {
    rejectPromoCodeInputIfDisabled(
      input.promoCode,
      input.preferredLocale === 'en' ? 'en' : 'ar',
    )
  } catch (err) {
    if (err instanceof CommerceError) {
      throw new RegistrationRequestError(err.message, err.code, err.status)
    }
    throw err
  }

  const serviceKind = parseServiceKind(input.serviceKind)
  const parsedGender = parseGender(input.gender)
  const gender = parsedGender.gender
  const fullName = input.fullName.trim()
  const locationInput = input.location.trim()
  const location = locationInput || '—'
  const email = normalizeEmail(input.email)

  if (!fullName || fullName.length < 2 || !isValidEmail(email) || (locationInput && locationInput.length < 2)) {
    throw new RegistrationRequestError('Invalid contact details.', 'validation_error')
  }

  const localeEarly = input.preferredLocale === 'en' ? 'en' : 'ar'
  const phone = resolveWhatsAppPhone(input.whatsappCountryCode, input.whatsappNationalNumber)
  if (!phone.ok) {
    throw new RegistrationRequestError(
      phone.code === 'required'
        ? localeEarly === 'en'
          ? 'Phone number is required.'
          : 'رقم الهاتف مطلوب.'
        : localeEarly === 'en'
          ? 'Invalid phone number.'
          : 'رقم الهاتف غير صالح.',
      'validation_error',
    )
  }

  let service
  try {
    service = await resolveRegistrationService(payload, serviceKind, input.serviceSlug, input.preferredLocale)
  } catch (err) {
    if (err instanceof RegistrationCatalogError) {
      throw new RegistrationRequestError(err.message, err.code, err.status)
    }
    throw err
  }

  const locale = input.preferredLocale === 'en' ? 'en' : 'ar'
  let packageSelectionKey: string | undefined
  let selectedCatalogPackage: string | undefined
  const rawPackage = input.packageSlug?.trim()
  if (rawPackage) {
    const catalog = normalizePackageSelectionToCatalogSlug(rawPackage)
    if (!catalog) {
      throw new RegistrationRequestError('Unknown package selection.', 'validation_error')
    }
    const binding = assertPackageSelectionMatchesService({
      rawPackageKey: rawPackage,
      catalogSlug: catalog,
      serviceKind,
      serviceSlug: service.slug,
      locale,
    })
    if (!binding.ok) {
      throw new RegistrationRequestError(binding.message, binding.code, 400)
    }
    packageSelectionKey = rawPackage
    selectedCatalogPackage = catalog
  } else if (serviceKind === 'private_lesson_offering') {
    selectedCatalogPackage = normalizePackageSelectionToCatalogSlug(service.slug)
  }

  const couplesPackage = isCouplesInPersonPackageSelection({
    packageSelectionKey,
    catalogSlug: selectedCatalogPackage,
  })
  if (parsedGender.provided && !couplesPackage) {
    const eligible = assertApplicantEligible(service, gender)
    if (!eligible.ok) {
      throw new RegistrationRequestError(
        locale === 'en'
          ? 'This service is not available for the selected profile.'
          : 'هذه الخدمة غير متاحة للملف المختار.',
        'eligibility_blocked',
        403,
      )
    }
  }

  const fingerprint = registrationRequestFingerprint({
    email,
    fullName,
    whatsappE164: phone.e164,
    serviceKind,
    serviceSlug: input.serviceSlug,
    location,
    gender,
    customerNotes: input.customerNotes,
  })

  const idemKey = input.idempotencyKey?.trim() || ''

  if (idemKey) {
    const existing = await findByIdempotencyKey(payload, idemKey)
    if (existing) {
      if (
        fingerprintFromRegistrationDoc({
          ...existing,
          serviceSnapshot: existing.serviceSnapshot as { slug?: string | null } | null,
        }) !== fingerprint
      ) {
        throw new RegistrationRequestError(
          'Idempotency key was already used with different parameters.',
          'idempotency_conflict',
          409,
        )
      }
      return { requestReference: existing.requestReference, status: 'new' }
    }
  }

  const now = new Date()
  const ref = generateRegistrationRequestReference(now)

  const serviceSnapshot = {
    slug: service.slug,
    title: service.title,
    kind: service.kind,
    pricingMode: service.pricingMode,
    courseId: service.courseId,
    studioOfferingId: service.studioOfferingId,
    privateLessonOfferingId: service.privateLessonOfferingId,
    ...(selectedCatalogPackage ? { selectedPackageSlug: selectedCatalogPackage } : {}),
    ...(packageSelectionKey ? { packageSelectionKey } : {}),
  }

  let linkedStudentId: number | undefined
  const studentMatch = await payload.find({
    collection: STUDENTS_COLLECTION,
    where: { email: { equals: email } },
    limit: 1,
    overrideAccess: true,
  })
  if (studentMatch.docs[0]) linkedStudentId = studentMatch.docs[0].id

  const promoCode = promoCodesGloballyDisabled() ? undefined : readStoredPromoCode(input.promoCode)
  if (promoCode) {
    try {
      await withPgTransaction(async (client) => {
        await assertRegistrationPromoAtSubmit(
          client,
          promoCode,
          service.slug,
          linkedStudentId ?? null,
        )
      })
    } catch (err) {
      if (err instanceof CommerceError) {
        throw new RegistrationRequestError(err.message, err.code, err.status)
      }
      throw err
    }
  }

  const baseData = {
    requestReference: ref,
    status: 'new' as const,
    serviceKind,
    course: service.courseId,
    privateLessonOffering: service.privateLessonOfferingId,
    studioOffering: service.studioOfferingId,
    serviceSnapshot,
    fullName,
    email,
    whatsappCountryCode: phone.code!,
    whatsappNationalNumber: phone.national!,
    whatsappE164: phone.e164!,
    location,
    gender,
    customerNotes: input.customerNotes?.trim()?.slice(0, 4000) || undefined,
    preferredLocale: input.preferredLocale,
    audienceEligibilityAtSubmit: service.audienceEligibility,
    linkedStudent: linkedStudentId,
    promoCode: promoCode || undefined,
    idempotencyKey: idemKey || undefined,
    statusHistory: [
      {
        fromStatus: null,
        toStatus: 'new',
        changedAt: now.toISOString(),
        actorId: null,
        note: 'submitted',
      },
    ],
  }

  let doc
  try {
    doc = await payload.create({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      data: baseData,
      overrideAccess: true,
      context: CTX_SYSTEM,
    })
  } catch (err) {
    if (idemKey && isPgUniqueViolation(err, 'idempotency')) {
      const existing = await findByIdempotencyKey(payload, idemKey)
      if (existing) {
        if (
          fingerprintFromRegistrationDoc({
            ...existing,
            serviceSnapshot: existing.serviceSnapshot as { slug?: string | null } | null,
          }) !== fingerprint
        ) {
          throw new RegistrationRequestError(
            'Idempotency key was already used with different parameters.',
            'idempotency_conflict',
            409,
          )
        }
        return { requestReference: existing.requestReference, status: 'new' }
      }
    }
    throw err
  }

  await recordSecurityAudit(payload, 'registration_request_created', {
    actorType: 'system',
    subjectType: 'registration_request',
    subjectId: doc.id,
    metadata: { requestReference: ref, serviceKind, serviceSlug: service.slug },
  })

  return { requestReference: ref, status: 'new' }
}

async function getRequestOrThrow(payload: Payload, requestId: number) {
  const doc = await payload.findByID({
    collection: REGISTRATION_REQUESTS_COLLECTION,
    id: requestId,
    depth: 0,
    overrideAccess: true,
  })
  if (!doc) throw new RegistrationRequestStateError('Request not found.', 'not_found')
  return doc
}

export async function updateRegistrationInternalNotes(
  payload: Payload,
  requestId: number,
  actorUserId: number,
  internalNotes: string,
): Promise<void> {
  await payload.update({
    collection: REGISTRATION_REQUESTS_COLLECTION,
    id: requestId,
    data: { internalNotes: internalNotes.trim().slice(0, 8000) },
    overrideAccess: true,
    context: CTX_MANAGED,
  })
  await recordSecurityAudit(payload, 'registration_request_internal_notes_updated', {
    actorType: 'admin',
    actorId: actorUserId,
    subjectType: 'registration_request',
    subjectId: requestId,
  })
}

export async function transitionRegistrationRequest(
  payload: Payload,
  requestId: number,
  actorUserId: number,
  toStatus: RegistrationRequestStatus,
  note?: string,
): Promise<void> {
  await withRegistrationLock(requestId, async () => {
    const doc = await getRequestOrThrow(payload, requestId)
    const from = doc.status as RegistrationRequestStatus
    if (!canTransitionRegistrationRequest(from, toStatus)) {
      throw new RegistrationRequestStateError(`Cannot transition ${from} → ${toStatus}.`, 'invalid_status')
    }
    const now = new Date().toISOString()
    await payload.update({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      id: requestId,
      data: {
        status: toStatus,
        statusHistory: appendHistory(doc.statusHistory as StatusHistoryRow[], {
          fromStatus: from,
          toStatus,
          changedAt: now,
          actorId: actorUserId,
          note: note ?? toStatus,
        }),
      },
      overrideAccess: true,
      context: CTX_MANAGED,
    })
    await recordSecurityAudit(payload, 'registration_request_status_changed', {
      actorType: 'admin',
      actorId: actorUserId,
      subjectType: 'registration_request',
      subjectId: requestId,
      metadata: { from, to: toStatus },
    })
  })
}

export async function rejectRegistrationRequest(
  payload: Payload,
  requestId: number,
  actorUserId: number,
  input?: { customerRejectionReason?: string },
): Promise<void> {
  await withRegistrationLock(requestId, async () => {
    const doc = await getRequestOrThrow(payload, requestId)
    const from = doc.status as RegistrationRequestStatus
    if (from === 'rejected' || from === 'paid' || from === 'completed' || from === 'payment_pending') {
      throw new RegistrationRequestStateError('Cannot reject in current status.', 'invalid_status')
    }
    const now = new Date().toISOString()
    await payload.update({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      id: requestId,
      data: {
        status: 'rejected',
        customerRejectionReason: input?.customerRejectionReason?.trim()?.slice(0, 2000),
        statusHistory: appendHistory(doc.statusHistory as StatusHistoryRow[], {
          fromStatus: from,
          toStatus: 'rejected',
          changedAt: now,
          actorId: actorUserId,
          note: 'rejected',
        }),
      },
      overrideAccess: true,
      context: CTX_MANAGED,
    })
    const snap = doc.serviceSnapshot as { title?: string } | null
    await safeEnqueueRegistrationNotification(payload, {
      kind: 'rejected',
      requestId,
      requestReference: doc.requestReference,
      recipient: doc.email,
      locale: doc.preferredLocale === 'en' ? 'en' : 'ar',
      templatePayload: {
        fullName: doc.fullName,
        serviceTitle: snap?.title,
        customerRejectionReason: input?.customerRejectionReason,
        requestReference: doc.requestReference,
      },
    })
  })
}

export async function approveRegistrationRequest(
  payload: Payload,
  requestId: number,
  actorUserId: number,
  input: {
    /** Staff-entered final price in ILS (major units). Converted to agorot once here. */
    finalPriceIls?: number
    currency?: import('@/lib/catalog-currency').DisplayCurrency
    agreementDetails?: string
    locale: CatalogLocale
  },
): Promise<void> {
  await withRegistrationLock(requestId, async () => {
    const doc = await getRequestOrThrow(payload, requestId)
    const from = doc.status as RegistrationRequestStatus
    const linkedOrderId =
      typeof doc.linkedOrder === 'object' && doc.linkedOrder
        ? doc.linkedOrder.id
        : typeof doc.linkedOrder === 'number'
          ? doc.linkedOrder
          : null
    const resumeAccepted =
      from === 'accepted' && linkedOrderId == null && !doc.paymentLinkUrl
    if (from !== 'under_review' && from !== 'new' && !resumeAccepted) {
      throw new RegistrationRequestStateError('Approve only from new or under_review.', 'invalid_status')
    }

    const snap = doc.serviceSnapshot as {
      slug?: string
      title?: string
      pricingMode?: string
    } | null
    const serviceKind = doc.serviceKind as RegistrationServiceKind
    const service = await resolveRegistrationService(
      payload,
      serviceKind,
      snap?.slug ?? '',
      input.locale,
    )

    const staffPriceMinor =
      input.finalPriceIls != null
        ? parseStaffIlsMajorToMinor(input.finalPriceIls)
        : undefined
    let charge: Awaited<ReturnType<typeof resolveAuthoritativeRegistrationCharge>>
    try {
      charge = await resolveAuthoritativeRegistrationCharge(
        payload,
        doc,
        input.locale,
        staffPriceMinor,
      )
    } catch (err) {
      if (err instanceof RegistrationPaymentError) {
        throw new RegistrationRequestStateError(err.message, err.code)
      }
      throw err
    }
    const currency = charge.currency

    if (!resumeAccepted) {
      const now = new Date().toISOString()
      await payload.update({
        collection: REGISTRATION_REQUESTS_COLLECTION,
        id: requestId,
        data: {
          status: 'accepted',
          approvalSnapshot: {
            finalPriceMinor: charge.subtotalMinor,
            currency,
            agreementDetails: input.agreementDetails?.trim()?.slice(0, 4000),
            approvedAt: now,
            approvedBy: actorUserId,
          },
          statusHistory: appendHistory(doc.statusHistory as StatusHistoryRow[], {
            fromStatus: from,
            toStatus: 'accepted',
            changedAt: now,
            actorId: actorUserId,
            note: 'accepted',
          }),
        },
        overrideAccess: true,
        context: CTX_MANAGED,
      })
    }

    let payment: Awaited<ReturnType<typeof issueRegistrationPayment>>
    try {
      payment = await issueRegistrationPayment(payload, requestId, {
        finalPriceMinor: staffPriceMinor,
        currency,
        agreementDetails: input.agreementDetails,
        locale: input.locale,
      })
    } catch (err) {
      if (err instanceof RegistrationPaymentError) {
        throw new RegistrationRequestStateError(err.message, err.code)
      }
      throw err
    }

    const updated = await getRequestOrThrow(payload, requestId)
    await payload.update({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      id: requestId,
      data: {
        status: 'payment_pending',
        statusHistory: appendHistory(updated.statusHistory as StatusHistoryRow[], {
          fromStatus: 'accepted',
          toStatus: 'payment_pending',
          changedAt: new Date().toISOString(),
          actorId: actorUserId,
          note: 'payment_link_issued',
        }),
      },
      overrideAccess: true,
      context: CTX_MANAGED,
    })

    const refreshedDoc = await getRequestOrThrow(payload, requestId)

    // Validate payment URL before sending email
    try {
      validatePaymentCheckoutUrl(payment.checkoutUrl)
    } catch (err) {
      if (err instanceof PaymentUrlValidationError) {
        throw new RegistrationRequestStateError(
          `Payment link generation failed: ${err.message}. Cannot send approval email without valid payment URL.`,
          'payment_link_generation_failed',
        )
      }
      throw err
    }

    const publicPaymentUrl = await bindRegistrationPaymentLink(payload, requestId, payment.paymentId)
    const emailPayload = await buildRegistrationPaymentLinkSummary(
      payload,
      refreshedDoc,
      { ...payment, checkoutUrl: publicPaymentUrl, currency },
      { agreementDetails: input.agreementDetails },
    )
    await safeEnqueueRegistrationNotification(payload, {
      kind: 'payment_link',
      requestId,
      requestReference: doc.requestReference,
      recipient: doc.email,
      locale: input.locale === 'en' ? 'en' : doc.preferredLocale === 'en' ? 'en' : 'ar',
      scope: 'initial',
      templatePayload: emailPayload,
    })

    await recordSecurityAudit(payload, 'registration_request_approved', {
      actorType: 'admin',
      actorId: actorUserId,
      subjectType: 'registration_request',
      subjectId: requestId,
      metadata: { orderReference: payment.orderReference },
    })
  })
}

export async function resendRegistrationPaymentEmail(
  payload: Payload,
  requestId: number,
  actorUserId: number,
  locale: CatalogLocale,
): Promise<void> {
  await withRegistrationLock(requestId, async () => {
    const doc = await getRequestOrThrow(payload, requestId)
    if (doc.status !== 'payment_pending') {
      throw new RegistrationRequestStateError('Resend only when payment is pending.', 'invalid_status')
    }
    let checkoutUrl: string
    try {
      checkoutUrl = validatePaymentCheckoutUrl(doc.paymentLinkUrl)
    } catch (err) {
      if (err instanceof PaymentUrlValidationError) {
        throw new RegistrationRequestStateError('No valid payment link on this request.', 'payment_link_missing')
      }
      throw err
    }
    const charge = await resolveRegistrationWhatsAppCharge(payload, doc)
    const approval = doc.approvalSnapshot as { agreementDetails?: string } | null | undefined
    const agreementDetails = approval?.agreementDetails
    const linkedOrderId =
      typeof doc.linkedOrder === 'object' && doc.linkedOrder
        ? doc.linkedOrder.id
        : typeof doc.linkedOrder === 'number'
          ? doc.linkedOrder
          : null
    let orderReference = `REG-${doc.id}`
    if (linkedOrderId) {
      const orderRow = await payload.findByID({
        collection: ORDERS_COLLECTION,
        id: linkedOrderId,
        overrideAccess: true,
      })
      if (orderRow?.orderReference) orderReference = orderRow.orderReference
    }

    const manualToken = `${Date.now()}`
    const paymentRows = linkedOrderId
      ? await payload.find({
          collection: PAYMENTS_COLLECTION,
          where: { and: [{ order: { equals: linkedOrderId } }, { status: { equals: 'initiated' } }] },
          sort: '-createdAt',
          limit: 1,
          overrideAccess: true,
        })
      : { docs: [] }
    const currentPayment = paymentRows.docs[0]
    if (!currentPayment) {
      throw new RegistrationRequestStateError('No current payment attempt.', 'payment_link_missing')
    }
    const publicPaymentUrl = await bindRegistrationPaymentLink(payload, requestId, currentPayment.id)
    const emailPayload = await buildRegistrationPaymentLinkSummary(
      payload,
      doc,
      {
        checkoutUrl: publicPaymentUrl,
        orderReference,
        totalMinor: charge.amountMinor,
        discountMinor: 0,
        subtotalMinor: charge.amountMinor,
        currency: charge.currency as import('@/lib/catalog-currency').DisplayCurrency,
      },
      { agreementDetails: agreementDetails || undefined, isReminder: true },
    )
    await safeEnqueueRegistrationNotification(payload, {
      kind: 'payment_link',
      requestId,
      requestReference: doc.requestReference,
      recipient: doc.email,
      locale: locale === 'en' ? 'en' : doc.preferredLocale === 'en' ? 'en' : 'ar',
      scope: 'manual_resend',
      manualToken,
      skipIfApprovalAlreadySent: false,
      templatePayload: emailPayload,
    })
    await recordSecurityAudit(payload, 'registration_request_status_changed', {
      actorType: 'admin',
      actorId: actorUserId,
      subjectType: 'registration_request',
      subjectId: requestId,
      metadata: { action: 'email_payment_resend' },
    })
  })
}

export async function reissueRegistrationPaymentLink(
  payload: Payload,
  requestId: number,
  actorUserId: number,
  locale: CatalogLocale,
): Promise<{ orderReference: string; checkoutUrl: string }> {
  return withRegistrationLock(requestId, async () => {
    const doc = await getRequestOrThrow(payload, requestId)
    if (doc.status !== 'payment_pending') {
      throw new RegistrationRequestStateError('Reissue only when payment is pending.', 'invalid_status')
    }
    const approval = doc.approvalSnapshot
    if (typeof approval?.finalPriceMinor !== 'number') {
      throw new RegistrationRequestStateError('Approval snapshot missing price.', 'price_missing')
    }
    const currency =
      approval.currency && isDisplayCurrency(String(approval.currency)) ? approval.currency : 'ILS'

    const payment = await issueRegistrationPayment(payload, requestId, {
      finalPriceMinor: approval.finalPriceMinor,
      currency,
      locale,
    })

    await recordSecurityAudit(payload, 'registration_request_status_changed', {
      actorType: 'admin',
      actorId: actorUserId,
      subjectType: 'registration_request',
      subjectId: requestId,
      metadata: { action: 'payment_link_reissued', orderReference: payment.orderReference },
    })

    return payment
  })
}

export { PendingRequestDeleteError as RegistrationRequestDeleteError }

export async function deleteRegistrationRequest(
  payload: Payload,
  requestId: number,
  actorUserId: number,
): Promise<void> {
  const doc = await getRequestOrThrow(payload, requestId)
  try {
    await assertRegistrationRequestDeletable(payload, doc)
  } catch (e) {
    if (e instanceof PendingRequestDeleteError) {
      throw new RegistrationRequestStateError(e.message, e.code)
    }
    throw e
  }

  const actor = await payload.findByID({ collection: 'users', id: actorUserId, overrideAccess: true })
  await payload.delete({
    collection: REGISTRATION_REQUESTS_COLLECTION,
    id: requestId,
    overrideAccess: true,
    user: actor ?? undefined,
  })

  await recordSecurityAudit(payload, 'registration_request_status_changed', {
    actorType: 'admin',
    actorId: actorUserId,
    subjectType: 'registration_request',
    subjectId: requestId,
    metadata: {
      action: 'deleted',
      requestReference: doc.requestReference,
    },
  })
}
