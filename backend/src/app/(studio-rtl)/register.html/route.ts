import registerAr from '@/studio/content/register.ar.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(registerAr as StudioPageContent, 'ar', 'rtl')