import type { MessageKey } from '@/academy-os/i18n/messages'

export type ReadinessInput = {
  titleAr?: string | null
  titleEn?: string | null
  shortDescriptionAr?: string | null
  hasCover: boolean
  publishedLessons: number
  pricing: { amountMinor: number; enabled?: boolean | null }[]
}

export type ReadinessItem = { key: MessageKey; done: boolean }

/** Editorial checklist only; it never changes publication or commercial settings. */
export function courseReadiness(input: ReadinessInput): ReadinessItem[] {
  return [
    { key: 'checkTitleAr', done: Boolean(input.titleAr?.trim()) },
    { key: 'checkTitleEn', done: Boolean(input.titleEn?.trim()) },
    { key: 'checkShortDescription', done: Boolean(input.shortDescriptionAr?.trim()) },
    { key: 'checkCover', done: input.hasCover },
    { key: 'checkPublishedLesson', done: input.publishedLessons > 0 },
    { key: 'checkPrice', done: input.pricing.some((p) => p.enabled && p.amountMinor > 0) },
  ]
}
