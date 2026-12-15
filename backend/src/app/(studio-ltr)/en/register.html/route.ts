import registerEn from '@/studio/content/register.en.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(registerEn as StudioPageContent, 'en', 'ltr')