import contactAr from '@/studio/content/contact.ar.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(contactAr as StudioPageContent, 'ar', 'rtl')