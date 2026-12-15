import coursesEn from '@/studio/content/courses.en.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(coursesEn as StudioPageContent, 'en', 'ltr')