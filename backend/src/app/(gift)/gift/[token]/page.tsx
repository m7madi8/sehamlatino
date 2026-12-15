import type { Metadata } from 'next'
import React from 'react'

import { getGiftCopy, parseGiftLocale } from '@/gift-landing/copy'
import { GiftExperience } from '@/gift-landing/GiftExperience'
import { isWellFormedGiftPageToken } from '@/lib/gift-token'

export const dynamic = 'force-dynamic'

type PageProps = {
  params: Promise<{ token: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const locale = parseGiftLocale((await searchParams).lang)
  return {
    title: locale === 'en' ? 'A gift for you — Seham Latino' : 'هدية لك — سهام لاتينو',
    robots: { index: false, follow: false, nocache: true },
    referrer: 'no-referrer',
  }
}

/**
 * Recipient gift landing. The secret token only travels in the path; the redemption code is never
 * rendered here — it is fetched on demand through the claim API after the recipient opens the gift.
 */
export default async function GiftPage({ params, searchParams }: PageProps) {
  const { token } = await params
  const locale = parseGiftLocale((await searchParams).lang)
  const copy = getGiftCopy(locale)

  return (
    <main className="gl" lang={locale} dir={copy.dir}>
      <GiftExperience
        token={token}
        locale={locale}
        tokenWellFormed={isWellFormedGiftPageToken(token)}
      />
    </main>
  )
}
