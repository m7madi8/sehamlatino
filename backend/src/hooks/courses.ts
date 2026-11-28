import type { CollectionBeforeChangeHook } from 'payload'

import { validateAccessDuration } from '@/lib/catalog-access-duration'
import { validateCoursePricing, type CoursePriceRow } from '@/lib/catalog-currency'
import { recordSecurityAudit } from '@/services/audit-log'

const PURCHASABLE_STATUSES = new Set(['published'])

export const normalizeCourseSlug: CollectionBeforeChangeHook = ({ data }) => {
  if (data?.slug && typeof data.slug === 'string') {
    data.slug = data.slug
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
  }
  return data
}

export const validateCourseBusinessRules: CollectionBeforeChangeHook = async ({ data, req }) => {
  if (!data) return data

  const pricing = (data.pricing as CoursePriceRow[] | undefined) ?? []
  if (pricing.length > 0) {
    const pricingError = validateCoursePricing(pricing)
    if (pricingError) throw new Error(pricingError)
  } else if (data.status === 'published') {
    throw new Error('Published courses require pricing rows.')
  }

  const accessPolicy = data.accessDuration as { kind?: string; value?: number | null }
  if (accessPolicy) {
    const accessError = validateAccessDuration({
      kind: accessPolicy.kind as 'calendar_months' | 'fixed_days' | 'lifetime',
      value: accessPolicy.value,
    })
    if (accessError) throw new Error(accessError)
  }

  if (data.status === 'published' && data.visibility === 'public') {
    const enabledPrices = pricing.filter((p) => p.enabled)
    if (!enabledPrices.length) {
      throw new Error('Published public courses require at least one enabled display price.')
    }
    if (PURCHASABLE_STATUSES.has(String(data.status)) && data.purchasable === true) {
      const accepted = enabledPrices.some((p) => p.acceptedForPayment)
      if (!accepted) {
        throw new Error('Purchasable courses require at least one enabled price accepted for payment.')
      }
    }
    if (!data.slug) throw new Error('Published courses require a slug.')
  }

  if (data.status === 'coming_soon') {
    data.purchasable = false
  }

  if (data.status === 'draft' || data.status === 'archived') {
    data.purchasable = false
  }

  const catalogReady =
    data.visibility === 'public' &&
    (data.status === 'published' || data.status === 'coming_soon') &&
    Boolean(data.slug) &&
    Boolean(data.title)
  data.catalogReady = catalogReady
  const preserveCommercial =
    process.env.APP_ENV === 'test' &&
    (req?.context as { preserveCommercialReady?: boolean } | undefined)?.preserveCommercialReady ===
      true
  if (!preserveCommercial) {
    data.commercialReady = false
  }

  if (data.status === 'published' && !data.publishedAt) {
    data.publishedAt = new Date().toISOString()
  }

  return data
}

export const auditCourseChanges: CollectionBeforeChangeHook = async ({
  data,
  originalDoc,
  operation,
  req,
}) => {
  if (operation === 'create' && req?.user) {
    await recordSecurityAudit(req.payload, 'course_created', {
      actorType: 'admin',
      actorId: req.user.id,
      subjectType: 'course',
      subjectId: data?.slug as string,
    })
  }

  if (operation === 'update' && originalDoc && req?.user) {
    if (originalDoc.status !== data?.status && data?.status === 'published') {
      await recordSecurityAudit(req.payload, 'course_published', {
        actorType: 'admin',
        actorId: req.user.id,
        subjectType: 'course',
        subjectId: String(originalDoc.id),
      })
    }
    if (originalDoc.status !== data?.status && data?.status === 'archived') {
      await recordSecurityAudit(req.payload, 'course_archived', {
        actorType: 'admin',
        actorId: req.user.id,
        subjectType: 'course',
        subjectId: String(originalDoc.id),
      })
    }
    if (JSON.stringify(originalDoc.pricing) !== JSON.stringify(data?.pricing)) {
      await recordSecurityAudit(req.payload, 'course_price_changed', {
        actorType: 'admin',
        actorId: req.user.id,
        subjectType: 'course',
        subjectId: String(originalDoc.id),
      })
    }
    if (JSON.stringify(originalDoc.accessDuration) !== JSON.stringify(data?.accessDuration)) {
      await recordSecurityAudit(req.payload, 'course_access_policy_changed', {
        actorType: 'admin',
        actorId: req.user.id,
        subjectType: 'course',
        subjectId: String(originalDoc.id),
      })
    }
  }

  return data
}