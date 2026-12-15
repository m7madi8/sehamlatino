import redeemGiftAr from '@/studio/content/redeem-gift.ar.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(redeemGiftAr as StudioPageContent, 'ar', 'rtl')