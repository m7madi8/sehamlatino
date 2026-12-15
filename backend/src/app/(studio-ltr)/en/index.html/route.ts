import homeEn from '@/studio/content/home.en.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(homeEn as StudioPageContent, 'en', 'ltr')