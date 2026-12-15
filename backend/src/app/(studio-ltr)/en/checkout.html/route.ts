import checkoutEn from '@/studio/content/checkout.en.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(checkoutEn as StudioPageContent, 'en', 'ltr')