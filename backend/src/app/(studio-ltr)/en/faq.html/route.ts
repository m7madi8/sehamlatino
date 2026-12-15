import faqEn from '@/studio/content/faq.en.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(faqEn as StudioPageContent, 'en', 'ltr')