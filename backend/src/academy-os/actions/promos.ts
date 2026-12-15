'use server'

import { withStaffPayload } from '@/academy-os/actions/staff'
import { safeRevalidate } from '@/academy-os/lib/revalidate'
import { PROMO_CODES_COLLECTION } from '@/lib/constants'

export async function setPromoEnabled(promoId: number, enabled: boolean) {
  return withStaffPayload(async ({ payload, user }) => {
    await payload.update({
      collection: PROMO_CODES_COLLECTION,
      id: promoId,
      data: { enabled },
      user,
      overrideAccess: false,
    })
    safeRevalidate('/os/promos')
    return { ok: true as const }
  })
}
