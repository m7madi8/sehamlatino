'use server'

import { withStaffPayload } from '@/academy-os/actions/staff'
import { safeRevalidate } from '@/academy-os/lib/revalidate'
import { recordSecurityAudit } from '@/services/audit-log'
import type { DisplayCurrency } from '@/lib/catalog-currency'

export type AcademySettingsInput = {
  academyName: string
  defaultLocale: 'ar' | 'en'
  supportedDisplayCurrencies: DisplayCurrency[]
  contactEmail: string
  publicSupportNoteAr?: string
  publicSupportNoteEn?: string
}

export async function saveAcademySettings(input: AcademySettingsInput) {
  return withStaffPayload(async ({ payload, user }) => {
    if (!input.academyName.trim()) throw new Error('Academy name is required.')
    if (!input.contactEmail.includes('@')) throw new Error('Valid contact email is required.')

    await payload.updateGlobal({
      slug: 'academy-settings',
      data: {
        academyName: input.academyName.trim(),
        defaultLocale: input.defaultLocale,
        supportedDisplayCurrencies: input.supportedDisplayCurrencies,
        contactEmail: input.contactEmail.trim(),
      },
      user,
      overrideAccess: false,
    })

    await payload.updateGlobal({
      slug: 'academy-settings',
      locale: 'ar',
      data: { publicSupportNote: input.publicSupportNoteAr?.trim() || undefined },
      user,
      overrideAccess: false,
    })

    await payload.updateGlobal({
      slug: 'academy-settings',
      locale: 'en',
      data: { publicSupportNote: input.publicSupportNoteEn?.trim() || undefined },
      user,
      overrideAccess: false,
    })

    await recordSecurityAudit(payload, 'academy_settings_updated', {
      actorType: 'admin',
      actorId: user.id,
      metadata: { scope: 'academy-settings' },
    })

    safeRevalidate('/os/settings')
    return { ok: true as const }
  })
}