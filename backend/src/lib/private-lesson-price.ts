import { MoneyMinorError, assertIntegerMinor } from '@/lib/money-minor'
import { PRIVATE_LESSON_MAX_PRICE_MINOR } from '@/lib/private-lesson-constants'

/** Validates staff-approved private-lesson price (minor units). */
export function assertPrivateLessonApprovedPriceMinor(value: unknown): number {
  const minor = assertIntegerMinor(value, 'finalPriceMinor')
  if (minor < 1) {
    throw new MoneyMinorError('finalPriceMinor must be >= 1.')
  }
  if (minor > PRIVATE_LESSON_MAX_PRICE_MINOR) {
    throw new MoneyMinorError(
      `finalPriceMinor exceeds maximum allowed (${PRIVATE_LESSON_MAX_PRICE_MINOR} minor units).`,
    )
  }
  return minor
}