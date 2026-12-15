import faqAr from '@/studio/content/faq.ar.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(faqAr as StudioPageContent, 'ar', 'rtl')