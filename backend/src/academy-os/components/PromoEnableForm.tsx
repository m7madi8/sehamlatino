'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'

import { setPromoEnabled } from '@/academy-os/actions/promos'
import { Button } from '@/academy-os/components/ui/Button'
import { t, type OsLocale } from '@/academy-os/i18n/messages'

export function PromoEnableForm({
  locale,
  promoId,
  enabled,
}: {
  locale: OsLocale
  promoId: number
  enabled: boolean
}) {
  const router = useRouter()
  const [pending, start] = useTransition()

  return (
    <Button
      type="button"
      size="sm"
      variant={enabled ? 'danger' : 'secondary'}
      loading={pending}
      onClick={() => {
        start(async () => {
          try {
            await setPromoEnabled(promoId, !enabled)
            router.refresh()
          } catch {
            /* keep current state; refresh will restore */
            router.refresh()
          }
        })
      }}
    >
      {enabled ? t(locale, 'promoDisable') : t(locale, 'promoEnable')}
    </Button>
  )
}
