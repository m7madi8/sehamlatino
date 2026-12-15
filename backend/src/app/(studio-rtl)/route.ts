import homeAr from '@/studio/content/home.ar.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(homeAr as StudioPageContent, 'ar', 'rtl')