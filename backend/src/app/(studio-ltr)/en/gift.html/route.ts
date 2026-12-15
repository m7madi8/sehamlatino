import giftEn from '@/studio/content/gift.en.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(giftEn as StudioPageContent, 'en', 'ltr')