import redeemGiftEn from '@/studio/content/redeem-gift.en.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(redeemGiftEn as StudioPageContent, 'en', 'ltr')