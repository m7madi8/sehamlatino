import accountAr from '@/studio/content/account.ar.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(accountAr as StudioPageContent, 'ar', 'rtl')