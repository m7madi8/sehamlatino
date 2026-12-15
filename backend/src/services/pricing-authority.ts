import type { DisplayCurrency } from '@/lib/catalog-currency'
import { isDisplayCurrency, type CoursePriceRow } from '@/lib/catalog-currency'
import type { Course } from '@/payload-types'
import type { OrderPricingSnapshot } from '@/lib/commerce-constants'
import { assertIntegerMinor, MoneyMinorError } from '@/lib/money-minor'
import { CommerceError } from '@/services/commerce-errors'

export function resolveAuthoritativePrice(
  course: Course,
  currency: string,
): { amountMinor: number; row: CoursePriceRow; snapshot: OrderPricingSnapshot } {
  if (!isDisplayCurrency(currency)) {
    throw new CommerceError('Unsupported currency.', 'invalid_currency', 400)
  }

  const pricing = (course.pricing ?? []) as CoursePriceRow[]
  const row = pricing.find((p) => p.currency === currency)
  if (!row || !row.enabled) {
    throw new CommerceError('Currency is not offered for this course.', 'currency_not_available', 400)
  }
  try {
    assertIntegerMinor(row.amountMinor, 'amountMinor')
  } catch (err) {
    if (err instanceof MoneyMinorError) {
      throw new CommerceError('Catalog price is invalid.', 'pricing_invalid', 500)
    }
    throw err
  }

  const snapshot: OrderPricingSnapshot = {
    courseId: course.id,
    courseSlug: course.slug,
    currency,
    amountMinor: row.amountMinor,
    acceptedForPayment: row.acceptedForPayment === true,
    commercialReady: course.commercialReady === true,
    purchasable: course.purchasable === true,
    snapshottedAt: new Date().toISOString(),
  }

  return { amountMinor: row.amountMinor, row, snapshot }
}

export function assertCourseCommerciallyPurchasable(course: Course, currency: DisplayCurrency): void {
  if (course.status !== 'published' || course.visibility !== 'public') {
    throw new CommerceError('Course is not available for purchase.', 'course_not_purchasable', 403)
  }
  if (course.purchasable !== true) {
    throw new CommerceError('Checkout is not enabled for this course.', 'commerce_disabled', 403)
  }
  if (course.commercialReady !== true) {
    throw new CommerceError('Course is not commercially ready.', 'commerce_not_ready', 403)
  }
  const { row } = resolveAuthoritativePrice(course, currency)
  if (row.acceptedForPayment !== true) {
    throw new CommerceError('Payment is not accepted for this currency yet.', 'payment_currency_disabled', 403)
  }
}