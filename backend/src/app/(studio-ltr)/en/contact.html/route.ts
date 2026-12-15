import contactEn from '@/studio/content/contact.en.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(contactEn as StudioPageContent, 'en', 'ltr')