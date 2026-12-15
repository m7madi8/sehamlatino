import giftAr from '@/studio/content/gift.ar.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(giftAr as StudioPageContent, 'ar', 'rtl')