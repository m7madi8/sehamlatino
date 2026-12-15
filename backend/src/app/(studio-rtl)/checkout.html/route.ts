import checkoutAr from '@/studio/content/checkout.ar.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(checkoutAr as StudioPageContent, 'ar', 'rtl')